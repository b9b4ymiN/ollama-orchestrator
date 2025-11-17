import { Router, Request, Response } from 'express';
import { OrchestratorService } from '../services/orchestrator.service';
import { OllamaService } from '../services/ollama.service';
import { MCPService } from '../services/mcp.service';
import { cacheService } from '../services/cache.service';
import { AskRequestSchema } from '../types';
import { validateRequest } from '../middleware/validation.middleware';
import { toolCallRateLimiter } from '../middleware/security.middleware';
import { config } from '../config';
import { logger } from '../utils/logger';

const router = Router();
const orchestrator = new OrchestratorService();
const ollamaService = new OllamaService();
const mcpService = new MCPService();

/**
 * @swagger
 * /api/ask:
 *   post:
 *     summary: Process user prompt with LLM and optional tool calls
 *     description: |
 *       Main endpoint for processing user requests. The orchestrator will:
 *       1. Use conversation context if enabled
 *       2. Send prompt to Ollama LLM
 *       3. Execute tools if requested by LLM
 *       4. Return final response with context
 *     tags: [Core]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/AskRequest'
 *     responses:
 *       200:
 *         description: Request processed successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AskResponse'
 *       400:
 *         description: Invalid request format
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       429:
 *         description: Rate limit exceeded
 *       500:
 *         description: Server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.post(
  '/ask',
  validateRequest(AskRequestSchema),
  toolCallRateLimiter(
    config.security.max_tool_calls_per_minute,
    60000
  ),
  async (req: Request, res: Response) => {
    const requestId = req.headers['x-request-id'] as string;

    try {
      logger.info('Received /api/ask request', {
        request_id: requestId,
        user_id: req.body.user_id
      });

      const response = await orchestrator.processRequest(req.body);

      res.json(response);
    } catch (error) {
      logger.error('Error processing /api/ask request', {
        request_id: requestId,
        error: error instanceof Error ? error.message : 'Unknown error'
      });

      res.status(500).json({
        request_id: requestId,
        status: 'error',
        error: 'Failed to process request',
        result: {}
      });
    }
  }
);

/**
 * @swagger
 * /api/health:
 *   get:
 *     summary: Health check for all system components
 *     description: |
 *       Comprehensive health check that verifies:
 *       - Ollama LLM service connectivity
 *       - MCP tool service connectivity
 *       - Redis cache status (if enabled)
 *
 *       Returns overall status:
 *       - healthy: All components working
 *       - degraded: Core services working but cache down
 *       - unhealthy: Critical services unavailable
 *     tags: [System]
 *     responses:
 *       200:
 *         description: System is healthy or degraded
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/HealthResponse'
 *       503:
 *         description: System is unhealthy
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/HealthResponse'
 */
router.get('/health', async (req: Request, res: Response) => {
  try {
    // Run all health checks in parallel
    const [ollamaHealth, mcpHealth] = await Promise.all([
      ollamaService.healthCheck(),
      mcpService.healthCheck()
    ]);

    const cacheHealthy = cacheService.isHealthy();

    // Determine overall status
    const criticalComponentsHealthy = ollamaHealth.healthy && mcpHealth.healthy;
    const cacheStatus = config.cache.enabled ? cacheHealthy : true;

    let overallStatus: 'healthy' | 'degraded' | 'unhealthy';
    if (criticalComponentsHealthy && cacheStatus) {
      overallStatus = 'healthy';
    } else if (criticalComponentsHealthy) {
      overallStatus = 'degraded'; // Cache down but core services working
    } else {
      overallStatus = 'unhealthy';
    }

    const healthResponse = {
      status: overallStatus,
      timestamp: new Date().toISOString(),
      service: 'ollama-orchestrator',
      version: '1.0.0',
      components: {
        ollama: {
          status: ollamaHealth.healthy ? 'healthy' : 'unhealthy',
          latency_ms: ollamaHealth.latency_ms,
          error: ollamaHealth.error,
          url: config.ollama.base_url,
          model: config.ollama.model
        },
        mcp: {
          status: mcpHealth.healthy ? 'healthy' : 'unhealthy',
          latency_ms: mcpHealth.latency_ms,
          error: mcpHealth.error,
          url: config.mcp.base_url
        },
        cache: {
          enabled: config.cache.enabled,
          status: config.cache.enabled ? (cacheHealthy ? 'healthy' : 'unhealthy') : 'disabled'
        }
      }
    };

    const statusCode = overallStatus === 'healthy' ? 200 : overallStatus === 'degraded' ? 200 : 503;
    res.status(statusCode).json(healthResponse);
  } catch (error) {
    logger.error('Health check failed', {
      error: error instanceof Error ? error.message : 'Unknown error'
    });

    res.status(503).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      service: 'ollama-orchestrator',
      error: 'Health check failed'
    });
  }
});

/**
 * @swagger
 * /api/config:
 *   get:
 *     summary: Get current system configuration
 *     description: Returns sanitized configuration including model settings and allowed tools
 *     tags: [System]
 *     responses:
 *       200:
 *         description: Configuration retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ConfigResponse'
 */
router.get('/config', (req: Request, res: Response) => {
  res.json({
    ollama: {
      model: config.ollama.model,
      base_url: config.ollama.base_url
    },
    security: {
      allowed_tools: config.security.allowed_tools,
      require_approval_tools: config.security.require_approval_tools
    }
  });
});

export default router;

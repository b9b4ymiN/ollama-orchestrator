import { Router, Request, Response } from 'express';
import { OrchestratorService } from '../services/orchestrator.service';
import { AskRequestSchema } from '../types';
import { validateRequest } from '../middleware/validation.middleware';
import { toolCallRateLimiter } from '../middleware/security.middleware';
import { config } from '../config';
import { logger } from '../utils/logger';

const router = Router();
const orchestrator = new OrchestratorService();

/**
 * POST /api/ask
 * Main endpoint for processing user requests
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
 * GET /api/health
 * Health check endpoint
 */
router.get('/health', (req: Request, res: Response) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    service: 'ollama-orchestrator'
  });
});

/**
 * GET /api/config
 * Get current configuration (sanitized)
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

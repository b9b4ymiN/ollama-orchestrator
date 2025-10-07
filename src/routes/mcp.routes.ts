import { Router, Request, Response } from 'express';
import { MCPService } from '../services/mcp.service';
import { MCPProxyRequestSchema } from '../types';
import { validateRequest } from '../middleware/validation.middleware';
import { logger } from '../utils/logger';

const router = Router();
const mcpService = new MCPService();

/**
 * POST /internal/mcp/proxy
 * Internal endpoint for proxying MCP tool calls
 */
router.post(
  '/proxy',
  validateRequest(MCPProxyRequestSchema),
  async (req: Request, res: Response) => {
    const requestId = req.headers['x-request-id'] as string;

    try {
      logger.info('Received /internal/mcp/proxy request', {
        request_id: requestId,
        tool: req.body.tool,
        user_id: req.body.user_id
      });

      const response = await mcpService.callTool(
        {
          name: req.body.tool,
          args: req.body.args
        },
        req.body.request_id,
        req.body.user_id,
        req.body.session_id
      );

      if (!response.success) {
        return res.status(400).json(response);
      }

      res.json(response);
    } catch (error) {
      logger.error('Error processing /internal/mcp/proxy request', {
        request_id: requestId,
        error: error instanceof Error ? error.message : 'Unknown error'
      });

      res.status(500).json({
        success: false,
        error: 'Failed to process MCP request'
      });
    }
  }
);

/**
 * GET /internal/mcp/tools
 * Get list of available tools
 */
router.get('/tools', (req: Request, res: Response) => {
  res.json({
    available_tools: mcpService.getAvailableTools(),
    approval_required_tools: mcpService.getApprovalRequiredTools()
  });
});

export default router;

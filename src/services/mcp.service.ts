import axios, { AxiosInstance } from 'axios';
import { config } from '../config';
import { ToolCall, MCPProxyResponse } from '../types';
import { logger, logError, logMetric } from '../utils/logger';
import { sanitizeToolArgs } from '../utils/sanitizer';

export class MCPService {
  private client: AxiosInstance;

  constructor() {
    this.client = axios.create({
      baseURL: config.mcp.base_url,
      timeout: config.mcp.timeout_ms,
      headers: {
        'Content-Type': 'application/json'
      }
    });
  }

  async callTool(
    toolCall: ToolCall,
    requestId: string,
    userId: string,
    sessionId: string
  ): Promise<MCPProxyResponse> {
    const startTime = Date.now();

    try {
      // Validate tool is in allowlist
      if (!this.isToolAllowed(toolCall.name)) {
        throw new Error(`Tool '${toolCall.name}' is not in the allowlist`);
      }

      // Check if tool requires approval
      if (this.requiresApproval(toolCall.name)) {
        logger.warn('Tool requires human approval', {
          request_id: requestId,
          tool: toolCall.name,
          user_id: userId
        });

        return {
          success: false,
          error: `Tool '${toolCall.name}' requires human approval. Please approve this action before proceeding.`
        };
      }

      // Sanitize arguments
      const sanitizedArgs = sanitizeToolArgs(toolCall.args);

      logger.info('Calling MCP tool', {
        request_id: requestId,
        tool: toolCall.name,
        user_id: userId
      });

      // Call MCP server
      const response = await this.client.post(`/mcp/tools/${toolCall.name}/call`, {
        request_id: requestId,
        tool: toolCall.name,
        args: sanitizedArgs,
        user_id: userId,
        session_id: sessionId
      });

      const latency = Date.now() - startTime;
      logMetric('mcp_latency_ms', latency, { request_id: requestId, tool: toolCall.name });

      logger.info('MCP tool call successful', {
        request_id: requestId,
        tool: toolCall.name,
        latency_ms: latency
      });

      return {
        success: true,
        result: response.data,
        mcp_raw: response.data
      };
    } catch (error) {
      const latency = Date.now() - startTime;
      logError(requestId, error as Error, {
        service: 'mcp',
        tool: toolCall.name,
        latency_ms: latency
      });

      // Retry logic
      if (config.mcp.retry_count > 0) {
        logger.info(`Retrying MCP tool call (attempt 1/${config.mcp.retry_count})`, {
          request_id: requestId,
          tool: toolCall.name
        });
        return this.retryToolCall(toolCall, requestId, userId, sessionId, 1);
      }

      return {
        success: false,
        error: `MCP tool call failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      };
    }
  }

  private async retryToolCall(
    toolCall: ToolCall,
    requestId: string,
    userId: string,
    sessionId: string,
    attempt: number
  ): Promise<MCPProxyResponse> {
    if (attempt > config.mcp.retry_count) {
      return {
        success: false,
        error: 'MCP service: Max retries exceeded'
      };
    }

    try {
      // Wait before retry (exponential backoff)
      await new Promise(resolve => setTimeout(resolve, Math.pow(2, attempt) * 1000));

      const sanitizedArgs = sanitizeToolArgs(toolCall.args);

      const response = await this.client.post(`/mcp/tools/${toolCall.name}/call`, {
        request_id: requestId,
        tool: toolCall.name,
        args: sanitizedArgs,
        user_id: userId,
        session_id: sessionId
      });

      return {
        success: true,
        result: response.data,
        mcp_raw: response.data
      };
    } catch (error) {
      logError(requestId, error as Error, {
        service: 'mcp',
        tool: toolCall.name,
        retry_attempt: attempt
      });

      if (attempt < config.mcp.retry_count) {
        return this.retryToolCall(toolCall, requestId, userId, sessionId, attempt + 1);
      }

      return {
        success: false,
        error: `MCP tool call failed after ${attempt} retries`
      };
    }
  }

  private isToolAllowed(toolName: string): boolean {
    return config.security.allowed_tools.includes(toolName);
  }

  private requiresApproval(toolName: string): boolean {
    return config.security.require_approval_tools.includes(toolName);
  }

  getAvailableTools(): string[] {
    return config.security.allowed_tools;
  }

  getApprovalRequiredTools(): string[] {
    return config.security.require_approval_tools;
  }

  /**
   * Health check for MCP service
   */
  async healthCheck(): Promise<{ healthy: boolean; latency_ms?: number; error?: string }> {
    const startTime = Date.now();

    try {
      // Try to get tools list as a health check
      const response = await this.client.get('/health', { timeout: 5000 });
      const latency = Date.now() - startTime;

      return {
        healthy: response.status === 200,
        latency_ms: latency
      };
    } catch (error) {
      return {
        healthy: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }
}

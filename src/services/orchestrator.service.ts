import { v4 as uuidv4 } from 'uuid';
import { OllamaService } from './ollama.service';
import { MCPService } from './mcp.service';
import { AskRequest, AskResponse, AuditLog } from '../types';
import { logger, logAudit, logError, logMetric } from '../utils/logger';

export class OrchestratorService {
  private ollamaService: OllamaService;
  private mcpService: MCPService;

  constructor() {
    this.ollamaService = new OllamaService();
    this.mcpService = new MCPService();
  }

  async processRequest(request: AskRequest): Promise<AskResponse> {
    const requestId = uuidv4();
    const timestamps = {
      received: new Date().toISOString(),
      ollama_start: '',
      ollama_end: '',
      mcp_start: '',
      mcp_end: '',
      completed: ''
    };

    logger.info('Processing new request', {
      request_id: requestId,
      user_id: request.user_id,
      session_id: request.session_id
    });

    try {
      // Step 1: Call Ollama to get initial response
      timestamps.ollama_start = new Date().toISOString();

      const llmOutput = await this.ollamaService.generate(
        request.prompt,
        requestId,
        {
          temperature: request.options?.temperature,
          max_tokens: request.options?.max_tokens
        }
      );

      timestamps.ollama_end = new Date().toISOString();

      // Step 2: Check if LLM wants to call a tool
      if (llmOutput.tool_call && request.options?.allow_tool_calls) {
        logger.info('LLM requested tool call', {
          request_id: requestId,
          tool: llmOutput.tool_call.name
        });

        // Step 3: Call MCP tool
        timestamps.mcp_start = new Date().toISOString();

        const mcpResponse = await this.mcpService.callTool(
          llmOutput.tool_call,
          requestId,
          request.user_id,
          request.session_id
        );

        timestamps.mcp_end = new Date().toISOString();

        if (!mcpResponse.success) {
          // Tool call failed, return error
          const errorResponse = this.createErrorResponse(
            requestId,
            timestamps,
            mcpResponse.error || 'Tool call failed'
          );

          this.logAuditTrail(request, requestId, timestamps, 'error', mcpResponse.error);

          return errorResponse;
        }

        // Step 4: Send tool result back to Ollama for finalization
        timestamps.ollama_start = new Date().toISOString();

        const finalPrompt = this.constructFinalPrompt(
          request.prompt,
          llmOutput.tool_call,
          mcpResponse.result
        );

        const finalOutput = await this.ollamaService.generate(
          finalPrompt,
          requestId,
          {
            temperature: request.options?.temperature,
            max_tokens: request.options?.max_tokens
          }
        );

        timestamps.ollama_end = new Date().toISOString();
        timestamps.completed = new Date().toISOString();

        const latency = this.calculateLatency(timestamps.received, timestamps.completed);

        logMetric('request_latency_ms', latency, {
          request_id: requestId,
          has_tool_call: 'true'
        });

        this.logAuditTrail(
          request,
          requestId,
          timestamps,
          'success',
          undefined,
          llmOutput.tool_call,
          mcpResponse.result,
          finalOutput.answer
        );

        return {
          request_id: requestId,
          status: 'completed',
          result: {
            answer: finalOutput.answer,
            tool_call: llmOutput.tool_call,
            tool_result: mcpResponse.result
          },
          meta: {
            timestamps,
            latency_ms: latency
          }
        };
      }

      // Step 5: Direct answer (no tool call needed)
      timestamps.completed = new Date().toISOString();

      const latency = this.calculateLatency(timestamps.received, timestamps.completed);

      logMetric('request_latency_ms', latency, {
        request_id: requestId,
        has_tool_call: 'false'
      });

      this.logAuditTrail(
        request,
        requestId,
        timestamps,
        'success',
        undefined,
        undefined,
        undefined,
        llmOutput.answer
      );

      return {
        request_id: requestId,
        status: 'completed',
        result: {
          answer: llmOutput.answer
        },
        meta: {
          timestamps,
          latency_ms: latency
        }
      };
    } catch (error) {
      timestamps.completed = new Date().toISOString();

      logError(requestId, error as Error, {
        user_id: request.user_id,
        session_id: request.session_id
      });

      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';

      this.logAuditTrail(request, requestId, timestamps, 'error', errorMessage);

      return this.createErrorResponse(requestId, timestamps, errorMessage);
    }
  }

  private constructFinalPrompt(
    originalPrompt: string,
    toolCall: { name: string; args: any },
    toolResult: any
  ): string {
    return `Original request: ${originalPrompt}

Tool called: ${toolCall.name}
Tool arguments: ${JSON.stringify(toolCall.args, null, 2)}
Tool result: ${JSON.stringify(toolResult, null, 2)}

Based on the tool result above, provide a comprehensive answer to the original request.
Remember to output valid JSON in the format: {"answer": "your response"}`;
  }

  private createErrorResponse(
    requestId: string,
    timestamps: any,
    errorMessage: string
  ): AskResponse {
    return {
      request_id: requestId,
      status: 'error',
      result: {},
      error: errorMessage,
      meta: {
        timestamps,
        latency_ms: this.calculateLatency(timestamps.received, timestamps.completed)
      }
    };
  }

  private calculateLatency(start: string, end: string): number {
    return new Date(end).getTime() - new Date(start).getTime();
  }

  private logAuditTrail(
    request: AskRequest,
    requestId: string,
    timestamps: any,
    status: 'success' | 'error',
    error?: string,
    toolCall?: { name: string; args: any },
    toolResult?: any,
    finalResponse?: string
  ): void {
    const auditLog: AuditLog = {
      request_id: requestId,
      timestamp: new Date().toISOString(),
      user_id: request.user_id,
      session_id: request.session_id,
      prompt: request.prompt,
      tool_calls: toolCall ? [toolCall] : undefined,
      mcp_responses: toolResult ? [toolResult] : undefined,
      final_response: finalResponse,
      status,
      error,
      latency_ms: this.calculateLatency(timestamps.received, timestamps.completed)
    };

    logAudit(auditLog);
  }
}

import { OrchestratorService } from '../../src/services/orchestrator.service';
import { OllamaService } from '../../src/services/ollama.service';
import { MCPService } from '../../src/services/mcp.service';
import { AskRequest } from '../../src/types';

jest.mock('../../src/services/ollama.service');
jest.mock('../../src/services/mcp.service');

describe('OrchestratorService', () => {
  let orchestratorService: OrchestratorService;
  let mockOllamaService: jest.Mocked<OllamaService>;
  let mockMCPService: jest.Mocked<MCPService>;

  beforeEach(() => {
    mockOllamaService = new OllamaService() as jest.Mocked<OllamaService>;
    mockMCPService = new MCPService() as jest.Mocked<MCPService>;

    orchestratorService = new OrchestratorService();
    (orchestratorService as any).ollamaService = mockOllamaService;
    (orchestratorService as any).mcpService = mockMCPService;
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('processRequest - Direct Answer', () => {
    it('should handle direct answer without tool call', async () => {
      const request: AskRequest = {
        user_id: 'user1',
        session_id: 'session1',
        prompt: 'What is 2+2?',
        options: {
          allow_tool_calls: true,
        },
      };

      mockOllamaService.generate = jest.fn().mockResolvedValue({
        answer: '2+2 equals 4',
      });

      const response = await orchestratorService.processRequest(request);

      expect(response.status).toBe('completed');
      expect(response.result.answer).toBe('2+2 equals 4');
      expect(response.result.tool_call).toBeUndefined();
      expect(mockOllamaService.generate).toHaveBeenCalledTimes(1);
      expect(mockMCPService.callTool).not.toHaveBeenCalled();
    });
  });

  describe('processRequest - With Tool Call', () => {
    it('should handle tool call workflow successfully', async () => {
      const request: AskRequest = {
        user_id: 'user1',
        session_id: 'session1',
        prompt: 'Get customer profile for ID 123',
        options: {
          allow_tool_calls: true,
        },
      };

      // First Ollama call returns tool_call
      mockOllamaService.generate = jest
        .fn()
        .mockResolvedValueOnce({
          tool_call: {
            name: 'get_customer_profile',
            args: { customer_id: 123 },
          },
        })
        // Second Ollama call returns final answer
        .mockResolvedValueOnce({
          answer: 'Customer John Doe is a Gold tier member',
        });

      // MCP returns tool result
      mockMCPService.callTool = jest.fn().mockResolvedValue({
        success: true,
        result: {
          name: 'John Doe',
          tier: 'Gold',
          total_spend: 10000,
        },
      });

      const response = await orchestratorService.processRequest(request);

      expect(response.status).toBe('completed');
      expect(response.result.answer).toBe('Customer John Doe is a Gold tier member');
      expect(response.result.tool_call).toEqual({
        name: 'get_customer_profile',
        args: { customer_id: 123 },
      });
      expect(response.result.tool_result).toEqual({
        name: 'John Doe',
        tier: 'Gold',
        total_spend: 10000,
      });

      expect(mockOllamaService.generate).toHaveBeenCalledTimes(2);
      expect(mockMCPService.callTool).toHaveBeenCalledTimes(1);
    });

    it('should handle MCP tool failure', async () => {
      const request: AskRequest = {
        user_id: 'user1',
        session_id: 'session1',
        prompt: 'Get customer profile',
        options: {
          allow_tool_calls: true,
        },
      };

      mockOllamaService.generate = jest.fn().mockResolvedValue({
        tool_call: {
          name: 'get_customer_profile',
          args: { customer_id: 999 },
        },
      });

      mockMCPService.callTool = jest.fn().mockResolvedValue({
        success: false,
        error: 'Customer not found',
      });

      const response = await orchestratorService.processRequest(request);

      expect(response.status).toBe('error');
      expect(response.error).toContain('Customer not found');
    });

    it('should skip tool call when allow_tool_calls is false', async () => {
      const request: AskRequest = {
        user_id: 'user1',
        session_id: 'session1',
        prompt: 'Get customer profile',
        options: {
          allow_tool_calls: false,
        },
      };

      mockOllamaService.generate = jest.fn().mockResolvedValue({
        tool_call: {
          name: 'get_customer_profile',
          args: { customer_id: 123 },
        },
      });

      const response = await orchestratorService.processRequest(request);

      expect(response.status).toBe('completed');
      expect(mockMCPService.callTool).not.toHaveBeenCalled();
    });
  });

  describe('processRequest - Error Handling', () => {
    it('should handle Ollama service errors', async () => {
      const request: AskRequest = {
        user_id: 'user1',
        session_id: 'session1',
        prompt: 'Test prompt',
        options: {},
      };

      mockOllamaService.generate = jest
        .fn()
        .mockRejectedValue(new Error('Ollama connection failed'));

      const response = await orchestratorService.processRequest(request);

      expect(response.status).toBe('error');
      expect(response.error).toContain('Ollama connection failed');
    });

    it('should include timestamps and latency in response', async () => {
      const request: AskRequest = {
        user_id: 'user1',
        session_id: 'session1',
        prompt: 'What is 2+2?',
        options: {},
      };

      mockOllamaService.generate = jest.fn().mockResolvedValue({
        answer: '4',
      });

      const response = await orchestratorService.processRequest(request);

      expect(response.meta).toBeDefined();
      expect(response.meta?.timestamps).toBeDefined();
      expect(response.meta?.timestamps.received).toBeDefined();
      expect(response.meta?.timestamps.completed).toBeDefined();
      expect(response.meta?.latency_ms).toBeGreaterThanOrEqual(0);
    });

    it('should generate unique request IDs', async () => {
      const request: AskRequest = {
        user_id: 'user1',
        session_id: 'session1',
        prompt: 'Test',
        options: {},
      };

      mockOllamaService.generate = jest.fn().mockResolvedValue({
        answer: 'OK',
      });

      const response1 = await orchestratorService.processRequest(request);
      const response2 = await orchestratorService.processRequest(request);

      expect(response1.request_id).toBeDefined();
      expect(response2.request_id).toBeDefined();
      expect(response1.request_id).not.toBe(response2.request_id);
    });
  });
});

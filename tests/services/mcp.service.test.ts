import axios from 'axios';
import { MCPService } from '../../src/services/mcp.service';
import { ToolCall } from '../../src/types';

jest.mock('axios');
jest.mock('../../src/config', () => ({
  config: {
    mcp: {
      base_url: 'http://localhost:3001',
      timeout_ms: 15000,
      retry_count: 1,
    },
    security: {
      allowed_tools: ['get_customer_profile', 'search_database', 'get_weather'],
      require_approval_tools: ['delete_customer', 'update_payment'],
    },
  },
}));

const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('MCPService', () => {
  let mcpService: MCPService;
  let mockPost: jest.Mock;

  beforeEach(() => {
    mockPost = jest.fn();
    mockedAxios.create = jest.fn().mockReturnValue({
      post: mockPost,
    });
    mcpService = new MCPService();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('callTool', () => {
    it('should successfully call an allowed tool', async () => {
      const toolCall: ToolCall = {
        name: 'get_customer_profile',
        args: { customer_id: 123 },
      };

      const mockResponse = {
        data: {
          customer_id: 123,
          name: 'John Doe',
          tier: 'Gold',
        },
      };

      mockPost.mockResolvedValue(mockResponse);

      const result = await mcpService.callTool(
        toolCall,
        'test-request-id',
        'user1',
        'session1'
      );

      expect(result.success).toBe(true);
      expect(result.result).toEqual(mockResponse.data);
      expect(mockPost).toHaveBeenCalledTimes(1);
      expect(mockPost).toHaveBeenCalledWith(
        '/mcp/tools/get_customer_profile/call',
        expect.objectContaining({
          request_id: 'test-request-id',
          tool: 'get_customer_profile',
          args: { customer_id: 123 },
          user_id: 'user1',
          session_id: 'session1',
        })
      );
    });

    it('should reject tool not in allowlist', async () => {
      const toolCall: ToolCall = {
        name: 'unauthorized_tool',
        args: {},
      };

      const result = await mcpService.callTool(
        toolCall,
        'test-request-id',
        'user1',
        'session1'
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain('not in the allowlist');
      expect(mockPost).not.toHaveBeenCalled();
    });

    it('should reject tools requiring approval', async () => {
      const toolCall: ToolCall = {
        name: 'delete_customer',
        args: { customer_id: 123 },
      };

      const result = await mcpService.callTool(
        toolCall,
        'test-request-id',
        'user1',
        'session1'
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain('requires human approval');
      expect(mockPost).not.toHaveBeenCalled();
    });

    it('should sanitize tool arguments', async () => {
      const toolCall: ToolCall = {
        name: 'search_database',
        args: {
          query: 'test; DROP TABLE users;',
          command: 'ls && rm -rf /',
        },
      };

      const mockResponse = {
        data: { results: [] },
      };

      mockPost.mockResolvedValue(mockResponse);

      await mcpService.callTool(toolCall, 'test-request-id', 'user1', 'session1');

      const callArgs = mockPost.mock.calls[0][1];
      expect(callArgs.args.query).not.toContain(';');
      expect(callArgs.args.command).not.toContain('&&');
    });

    it('should retry on failure', async () => {
      const toolCall: ToolCall = {
        name: 'get_weather',
        args: { city: 'Bangkok' },
      };

      mockPost
        .mockRejectedValueOnce(new Error('Network error'))
        .mockResolvedValueOnce({
          data: { temperature: 32, condition: 'sunny' },
        });

      const result = await mcpService.callTool(
        toolCall,
        'test-request-id',
        'user1',
        'session1'
      );

      expect(result.success).toBe(true);
      expect(mockPost).toHaveBeenCalledTimes(2);
    });

    it('should return error after max retries', async () => {
      const toolCall: ToolCall = {
        name: 'get_weather',
        args: { city: 'Bangkok' },
      };

      mockPost.mockRejectedValue(new Error('Network error'));

      const result = await mcpService.callTool(
        toolCall,
        'test-request-id',
        'user1',
        'session1'
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain('failed');
      expect(mockPost).toHaveBeenCalledTimes(2); // Initial + 1 retry
    });
  });

  describe('getAvailableTools', () => {
    it('should return list of allowed tools', () => {
      const tools = mcpService.getAvailableTools();

      expect(tools).toEqual([
        'get_customer_profile',
        'search_database',
        'get_weather',
      ]);
    });
  });

  describe('getApprovalRequiredTools', () => {
    it('should return list of approval required tools', () => {
      const tools = mcpService.getApprovalRequiredTools();

      expect(tools).toEqual(['delete_customer', 'update_payment']);
    });
  });
});

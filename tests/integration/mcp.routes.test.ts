import request from 'supertest';
import express, { Application } from 'express';
import mcpRoutes from '../../src/routes/mcp.routes';
import { MCPService } from '../../src/services/mcp.service';

jest.mock('../../src/services/mcp.service');

describe('MCP Routes Integration Tests', () => {
  let app: Application;
  let mockMCPService: jest.Mocked<MCPService>;

  beforeEach(() => {
    app = express();
    app.use(express.json());

    // Add request ID middleware for testing
    app.use((req, res, next) => {
      req.headers['x-request-id'] = 'test-request-id';
      next();
    });

    app.use('/internal/mcp', mcpRoutes);

    mockMCPService = new MCPService() as jest.Mocked<MCPService>;
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /internal/mcp/proxy', () => {
    it('should successfully proxy a tool call', async () => {
      const mockResponse = {
        success: true,
        result: {
          customer_id: 123,
          name: 'John Doe',
          tier: 'Gold',
        },
        mcp_raw: {
          customer_id: 123,
          name: 'John Doe',
          tier: 'Gold',
        },
      };

      MCPService.prototype.callTool = jest.fn().mockResolvedValue(mockResponse);

      const response = await request(app)
        .post('/internal/mcp/proxy')
        .send({
          request_id: 'test-uuid',
          tool: 'get_customer_profile',
          args: { customer_id: 123 },
          user_id: 'user1',
          session_id: 'session1',
        })
        .expect(200);

      expect(response.body).toEqual(mockResponse);
    });

    it('should reject invalid request format', async () => {
      const response = await request(app)
        .post('/internal/mcp/proxy')
        .send({
          // Missing required fields
          tool: 'get_customer_profile',
        })
        .expect(400);

      expect(response.body.status).toBe('error');
      expect(response.body.error).toBe('Validation failed');
    });

    it('should reject request with invalid UUID', async () => {
      const response = await request(app)
        .post('/internal/mcp/proxy')
        .send({
          request_id: 'not-a-valid-uuid',
          tool: 'get_customer_profile',
          args: {},
          user_id: 'user1',
          session_id: 'session1',
        })
        .expect(400);

      expect(response.body.status).toBe('error');
    });

    it('should handle tool call failures', async () => {
      const mockResponse = {
        success: false,
        error: 'Tool not found',
      };

      MCPService.prototype.callTool = jest.fn().mockResolvedValue(mockResponse);

      const response = await request(app)
        .post('/internal/mcp/proxy')
        .send({
          request_id: '550e8400-e29b-41d4-a716-446655440000',
          tool: 'nonexistent_tool',
          args: {},
          user_id: 'user1',
          session_id: 'session1',
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBeDefined();
    });

    it('should handle MCP service errors', async () => {
      MCPService.prototype.callTool = jest
        .fn()
        .mockRejectedValue(new Error('MCP connection failed'));

      const response = await request(app)
        .post('/internal/mcp/proxy')
        .send({
          request_id: '550e8400-e29b-41d4-a716-446655440000',
          tool: 'get_customer_profile',
          args: { customer_id: 123 },
          user_id: 'user1',
          session_id: 'session1',
        })
        .expect(500);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('Failed to process MCP request');
    });
  });

  describe('GET /internal/mcp/tools', () => {
    it('should return list of available tools', async () => {
      MCPService.prototype.getAvailableTools = jest
        .fn()
        .mockReturnValue(['get_customer_profile', 'search_database', 'get_weather']);

      MCPService.prototype.getApprovalRequiredTools = jest
        .fn()
        .mockReturnValue(['delete_customer', 'update_payment']);

      const response = await request(app).get('/internal/mcp/tools').expect(200);

      expect(response.body.available_tools).toEqual([
        'get_customer_profile',
        'search_database',
        'get_weather',
      ]);
      expect(response.body.approval_required_tools).toEqual([
        'delete_customer',
        'update_payment',
      ]);
    });

    it('should return arrays even if empty', async () => {
      MCPService.prototype.getAvailableTools = jest.fn().mockReturnValue([]);
      MCPService.prototype.getApprovalRequiredTools = jest.fn().mockReturnValue([]);

      const response = await request(app).get('/internal/mcp/tools').expect(200);

      expect(response.body.available_tools).toEqual([]);
      expect(response.body.approval_required_tools).toEqual([]);
    });
  });
});

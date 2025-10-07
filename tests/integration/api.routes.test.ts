import request from 'supertest';
import express, { Application } from 'express';
import apiRoutes from '../../src/routes/api.routes';
import { OrchestratorService } from '../../src/services/orchestrator.service';

jest.mock('../../src/services/orchestrator.service');

describe('API Routes Integration Tests', () => {
  let app: Application;
  let mockOrchestratorService: jest.Mocked<OrchestratorService>;

  beforeEach(() => {
    app = express();
    app.use(express.json());

    // Add request ID middleware for testing
    app.use((req, res, next) => {
      req.headers['x-request-id'] = 'test-request-id';
      next();
    });

    app.use('/api', apiRoutes);

    mockOrchestratorService = new OrchestratorService() as jest.Mocked<OrchestratorService>;
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/ask', () => {
    it('should successfully process a valid request', async () => {
      const mockResponse = {
        request_id: 'test-id',
        status: 'completed' as const,
        result: {
          answer: 'The capital of Thailand is Bangkok',
        },
        meta: {
          timestamps: {
            received: '2025-01-07T10:00:00Z',
            completed: '2025-01-07T10:00:01Z',
          },
          latency_ms: 1000,
        },
      };

      // Mock the orchestrator's processRequest method
      OrchestratorService.prototype.processRequest = jest
        .fn()
        .mockResolvedValue(mockResponse);

      const response = await request(app)
        .post('/api/ask')
        .send({
          user_id: 'user1',
          session_id: 'session1',
          prompt: 'What is the capital of Thailand?',
          options: {
            allow_tool_calls: true,
          },
        })
        .expect(200);

      expect(response.body).toEqual(mockResponse);
    });

    it('should reject request with missing required fields', async () => {
      const response = await request(app)
        .post('/api/ask')
        .send({
          user_id: 'user1',
          // Missing session_id and prompt
        })
        .expect(400);

      expect(response.body.status).toBe('error');
      expect(response.body.error).toBe('Validation failed');
    });

    it('should reject request with invalid prompt (empty string)', async () => {
      const response = await request(app)
        .post('/api/ask')
        .send({
          user_id: 'user1',
          session_id: 'session1',
          prompt: '',
        })
        .expect(400);

      expect(response.body.status).toBe('error');
    });

    it('should reject request with invalid options', async () => {
      const response = await request(app)
        .post('/api/ask')
        .send({
          user_id: 'user1',
          session_id: 'session1',
          prompt: 'Test',
          options: {
            max_tokens: -100, // Invalid: must be positive
          },
        })
        .expect(400);

      expect(response.body.status).toBe('error');
    });

    it('should handle orchestrator errors gracefully', async () => {
      OrchestratorService.prototype.processRequest = jest
        .fn()
        .mockRejectedValue(new Error('Service unavailable'));

      const response = await request(app)
        .post('/api/ask')
        .send({
          user_id: 'user1',
          session_id: 'session1',
          prompt: 'Test prompt',
        })
        .expect(500);

      expect(response.body.status).toBe('error');
      expect(response.body.error).toContain('Failed to process request');
    });

    it('should accept optional parameters', async () => {
      const mockResponse = {
        request_id: 'test-id',
        status: 'completed' as const,
        result: {
          answer: 'Test answer',
        },
      };

      OrchestratorService.prototype.processRequest = jest
        .fn()
        .mockResolvedValue(mockResponse);

      const response = await request(app)
        .post('/api/ask')
        .send({
          user_id: 'user1',
          session_id: 'session1',
          prompt: 'Test',
          options: {
            temperature: 0.9,
            max_tokens: 1024,
            use_context: false,
            allow_tool_calls: false,
          },
        })
        .expect(200);

      expect(response.body).toEqual(mockResponse);
    });
  });

  describe('GET /api/health', () => {
    it('should return health status', async () => {
      const response = await request(app).get('/api/health').expect(200);

      expect(response.body.status).toBe('healthy');
      expect(response.body.timestamp).toBeDefined();
      expect(response.body.service).toBe('ollama-orchestrator');
    });
  });

  describe('GET /api/config', () => {
    it('should return sanitized configuration', async () => {
      const response = await request(app).get('/api/config').expect(200);

      expect(response.body.ollama).toBeDefined();
      expect(response.body.security).toBeDefined();
      expect(response.body.security.allowed_tools).toBeDefined();
      expect(response.body.security.require_approval_tools).toBeDefined();
    });

    it('should not expose sensitive configuration', async () => {
      const response = await request(app).get('/api/config').expect(200);

      // Ensure sensitive data is not exposed
      expect(response.body).not.toHaveProperty('api_keys');
      expect(response.body).not.toHaveProperty('secrets');
      expect(response.body).not.toHaveProperty('passwords');
    });
  });
});

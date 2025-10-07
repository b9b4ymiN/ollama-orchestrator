import { Request, Response } from 'express';
import {
  rateLimiter,
  toolCallRateLimiter,
  requestIdMiddleware,
  errorHandler,
} from '../../src/middleware/security.middleware';

describe('Security Middleware', () => {
  let mockRequest: Partial<Request>;
  let mockResponse: Partial<Response>;
  let nextFunction: jest.Mock;

  beforeEach(() => {
    mockRequest = {
      ip: '127.0.0.1',
      body: {},
      headers: {},
      path: '/test',
      method: 'GET',
      socket: {
        remoteAddress: '127.0.0.1',
      } as any,
    };
    mockResponse = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
      setHeader: jest.fn().mockReturnThis(),
    };
    nextFunction = jest.fn();

    // Clear rate limit stores between tests
    jest.clearAllMocks();
  });

  describe('rateLimiter', () => {
    it('should allow requests within limit', () => {
      const middleware = rateLimiter(10, 60000);

      for (let i = 0; i < 10; i++) {
        middleware(mockRequest as Request, mockResponse as Response, nextFunction);
      }

      expect(nextFunction).toHaveBeenCalledTimes(10);
      expect(mockResponse.status).not.toHaveBeenCalled();
    });

    it('should set rate limit headers', () => {
      const middleware = rateLimiter(10, 60000);

      middleware(mockRequest as Request, mockResponse as Response, nextFunction);

      expect(mockResponse.setHeader).toHaveBeenCalledWith('X-RateLimit-Limit', '10');
      expect(mockResponse.setHeader).toHaveBeenCalledWith(
        'X-RateLimit-Remaining',
        expect.any(String)
      );
      expect(mockResponse.setHeader).toHaveBeenCalledWith(
        'X-RateLimit-Reset',
        expect.any(String)
      );
    });

    it('should block requests exceeding limit', () => {
      const middleware = rateLimiter(2, 60000);

      // First two requests should pass
      middleware(mockRequest as Request, mockResponse as Response, nextFunction);
      middleware(mockRequest as Request, mockResponse as Response, nextFunction);

      expect(nextFunction).toHaveBeenCalledTimes(2);

      // Third request should be blocked
      jest.clearAllMocks();
      middleware(mockRequest as Request, mockResponse as Response, nextFunction);

      expect(nextFunction).not.toHaveBeenCalled();
      expect(mockResponse.status).toHaveBeenCalledWith(429);
      expect(mockResponse.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'error',
          error: 'Rate limit exceeded',
          retry_after: expect.any(Number),
        })
      );
    });

    it('should reset limit after window expires', async () => {
      const middleware = rateLimiter(2, 100); // 100ms window

      // Use up the limit
      middleware(mockRequest as Request, mockResponse as Response, nextFunction);
      middleware(mockRequest as Request, mockResponse as Response, nextFunction);

      expect(nextFunction).toHaveBeenCalledTimes(2);

      // Wait for window to expire
      await new Promise(resolve => setTimeout(resolve, 150));

      // Should be able to make requests again
      jest.clearAllMocks();
      middleware(mockRequest as Request, mockResponse as Response, nextFunction);

      expect(nextFunction).toHaveBeenCalledTimes(1);
      expect(mockResponse.status).not.toHaveBeenCalled();
    });
  });

  describe('toolCallRateLimiter', () => {
    it('should allow tool calls within limit', () => {
      mockRequest.body = { user_id: 'user1' };
      const middleware = toolCallRateLimiter(5, 60000);

      for (let i = 0; i < 5; i++) {
        middleware(mockRequest as Request, mockResponse as Response, nextFunction);
      }

      expect(nextFunction).toHaveBeenCalledTimes(5);
      expect(mockResponse.status).not.toHaveBeenCalled();
    });

    it('should block tool calls exceeding limit', () => {
      mockRequest.body = { user_id: 'user1' };
      const middleware = toolCallRateLimiter(2, 60000);

      middleware(mockRequest as Request, mockResponse as Response, nextFunction);
      middleware(mockRequest as Request, mockResponse as Response, nextFunction);

      expect(nextFunction).toHaveBeenCalledTimes(2);

      jest.clearAllMocks();
      middleware(mockRequest as Request, mockResponse as Response, nextFunction);

      expect(nextFunction).not.toHaveBeenCalled();
      expect(mockResponse.status).toHaveBeenCalledWith(429);
      expect(mockResponse.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'error',
          error: 'Tool call rate limit exceeded',
        })
      );
    });

    it('should handle requests without user_id', () => {
      mockRequest.body = {};
      const middleware = toolCallRateLimiter(5, 60000);

      middleware(mockRequest as Request, mockResponse as Response, nextFunction);

      expect(nextFunction).toHaveBeenCalledTimes(1);
      expect(mockResponse.status).not.toHaveBeenCalled();
    });

    it('should track limits per user separately', () => {
      const middleware = toolCallRateLimiter(2, 60000);

      // User 1 makes 2 requests
      mockRequest.body = { user_id: 'user1' };
      middleware(mockRequest as Request, mockResponse as Response, nextFunction);
      middleware(mockRequest as Request, mockResponse as Response, nextFunction);

      // User 2 should still be able to make requests
      mockRequest.body = { user_id: 'user2' };
      jest.clearAllMocks();
      middleware(mockRequest as Request, mockResponse as Response, nextFunction);

      expect(nextFunction).toHaveBeenCalledTimes(1);
      expect(mockResponse.status).not.toHaveBeenCalled();
    });
  });

  describe('requestIdMiddleware', () => {
    it('should add request ID to headers when not present', () => {
      requestIdMiddleware(
        mockRequest as Request,
        mockResponse as Response,
        nextFunction
      );

      expect(mockRequest.headers!['x-request-id']).toBeDefined();
      expect(mockResponse.setHeader).toHaveBeenCalledWith(
        'X-Request-ID',
        mockRequest.headers!['x-request-id']
      );
      expect(nextFunction).toHaveBeenCalledTimes(1);
    });

    it('should preserve existing request ID', () => {
      mockRequest.headers = {
        'x-request-id': 'existing-id',
      };

      requestIdMiddleware(
        mockRequest as Request,
        mockResponse as Response,
        nextFunction
      );

      expect(mockRequest.headers['x-request-id']).toBe('existing-id');
      expect(mockResponse.setHeader).toHaveBeenCalledWith('X-Request-ID', 'existing-id');
      expect(nextFunction).toHaveBeenCalledTimes(1);
    });

    it('should generate unique request IDs', () => {
      const req1 = { ...mockRequest };
      const req2 = { ...mockRequest };

      requestIdMiddleware(req1 as Request, mockResponse as Response, nextFunction);
      requestIdMiddleware(req2 as Request, mockResponse as Response, nextFunction);

      expect(req1.headers!['x-request-id']).not.toBe(req2.headers!['x-request-id']);
    });
  });

  describe('errorHandler', () => {
    it('should handle Error objects', () => {
      const error = new Error('Test error');
      mockRequest.headers = { 'x-request-id': 'test-id' };

      errorHandler(
        error,
        mockRequest as Request,
        mockResponse as Response,
        nextFunction
      );

      expect(mockResponse.status).toHaveBeenCalledWith(500);
      expect(mockResponse.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'error',
          error: 'Internal server error',
          request_id: 'test-id',
        })
      );
    });

    it('should include request ID in error response', () => {
      const error = new Error('Test error');
      mockRequest.headers = { 'x-request-id': 'custom-request-id' };

      errorHandler(
        error,
        mockRequest as Request,
        mockResponse as Response,
        nextFunction
      );

      expect(mockResponse.json).toHaveBeenCalledWith(
        expect.objectContaining({
          request_id: 'custom-request-id',
        })
      );
    });
  });
});

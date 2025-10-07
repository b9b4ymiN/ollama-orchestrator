import { Request, Response } from 'express';
import { z } from 'zod';
import { validateRequest, validateHeaders } from '../../src/middleware/validation.middleware';

describe('Validation Middleware', () => {
  let mockRequest: Partial<Request>;
  let mockResponse: Partial<Response>;
  let nextFunction: jest.Mock;

  beforeEach(() => {
    mockRequest = {
      body: {},
      headers: {},
      path: '/test',
    };
    mockResponse = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
    nextFunction = jest.fn();
  });

  describe('validateRequest', () => {
    const testSchema = z.object({
      name: z.string().min(1),
      age: z.number().int().positive(),
      email: z.string().email(),
    });

    it('should pass validation with valid data', async () => {
      mockRequest.body = {
        name: 'John Doe',
        age: 30,
        email: 'john@example.com',
      };

      const middleware = validateRequest(testSchema);
      await middleware(
        mockRequest as Request,
        mockResponse as Response,
        nextFunction
      );

      expect(nextFunction).toHaveBeenCalledTimes(1);
      expect(mockResponse.status).not.toHaveBeenCalled();
    });

    it('should reject validation with invalid data', async () => {
      mockRequest.body = {
        name: '',
        age: -5,
        email: 'not-an-email',
      };

      const middleware = validateRequest(testSchema);
      await middleware(
        mockRequest as Request,
        mockResponse as Response,
        nextFunction
      );

      expect(nextFunction).not.toHaveBeenCalled();
      expect(mockResponse.status).toHaveBeenCalledWith(400);
      expect(mockResponse.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'error',
          error: 'Validation failed',
          details: expect.any(Array),
        })
      );
    });

    it('should reject validation with missing required fields', async () => {
      mockRequest.body = {
        name: 'John Doe',
      };

      const middleware = validateRequest(testSchema);
      await middleware(
        mockRequest as Request,
        mockResponse as Response,
        nextFunction
      );

      expect(nextFunction).not.toHaveBeenCalled();
      expect(mockResponse.status).toHaveBeenCalledWith(400);
    });

    it('should provide detailed error messages', async () => {
      mockRequest.body = {
        name: '',
        age: 'not a number',
        email: 'invalid',
      };

      const middleware = validateRequest(testSchema);
      await middleware(
        mockRequest as Request,
        mockResponse as Response,
        nextFunction
      );

      expect(mockResponse.json).toHaveBeenCalledWith(
        expect.objectContaining({
          details: expect.arrayContaining([
            expect.objectContaining({
              path: expect.any(String),
              message: expect.any(String),
            }),
          ]),
        })
      );
    });
  });

  describe('validateHeaders', () => {
    it('should pass when all required headers are present', () => {
      mockRequest.headers = {
        'content-type': 'application/json',
        'x-api-key': 'test-key',
      };

      const middleware = validateHeaders(['content-type', 'x-api-key']);
      middleware(mockRequest as Request, mockResponse as Response, nextFunction);

      expect(nextFunction).toHaveBeenCalledTimes(1);
      expect(mockResponse.status).not.toHaveBeenCalled();
    });

    it('should reject when required headers are missing', () => {
      mockRequest.headers = {
        'content-type': 'application/json',
      };

      const middleware = validateHeaders(['content-type', 'x-api-key']);
      middleware(mockRequest as Request, mockResponse as Response, nextFunction);

      expect(nextFunction).not.toHaveBeenCalled();
      expect(mockResponse.status).toHaveBeenCalledWith(400);
      expect(mockResponse.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'error',
          error: 'Missing required headers',
          details: ['x-api-key'],
        })
      );
    });

    it('should be case-insensitive for header names', () => {
      mockRequest.headers = {
        'Content-Type': 'application/json',
        'X-API-KEY': 'test-key',
      };

      const middleware = validateHeaders(['content-type', 'x-api-key']);
      middleware(mockRequest as Request, mockResponse as Response, nextFunction);

      expect(nextFunction).toHaveBeenCalledTimes(1);
    });

    it('should handle empty required headers array', () => {
      const middleware = validateHeaders([]);
      middleware(mockRequest as Request, mockResponse as Response, nextFunction);

      expect(nextFunction).toHaveBeenCalledTimes(1);
      expect(mockResponse.status).not.toHaveBeenCalled();
    });
  });
});

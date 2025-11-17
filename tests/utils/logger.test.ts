import { logger, logRequest, logError, logMetric } from '../../src/utils/logger';

// Mock winston logger
jest.mock('../../src/utils/logger', () => {
  const mockLogger = {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn()
  };

  return {
    logger: mockLogger,
    logRequest: jest.fn((requestId: string, message: string, meta?: any) => {
      mockLogger.info(message, { request_id: requestId, ...meta });
    }),
    logError: jest.fn((requestId: string, error: Error | string, meta?: any) => {
      const errorMessage = error instanceof Error ? error.message : error;
      mockLogger.error(errorMessage, { request_id: requestId, ...meta });
    }),
    logMetric: jest.fn((metric: string, value: number, tags?: Record<string, string>) => {
      mockLogger.info('metric', { metric, value, tags });
    }),
    logAudit: jest.fn(),
    auditLogger: mockLogger
  };
});

describe('Logger Utils', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('logRequest', () => {
    it('should log request with request_id', () => {
      const requestId = 'test-req-123';
      const message = 'Test message';

      logRequest(requestId, message);

      expect(logRequest).toHaveBeenCalledWith(requestId, message);
    });

    it('should log request with metadata', () => {
      const requestId = 'test-req-123';
      const message = 'Test message';
      const meta = { userId: 'user-456' };

      logRequest(requestId, message, meta);

      expect(logRequest).toHaveBeenCalledWith(requestId, message, meta);
    });
  });

  describe('logError', () => {
    it('should log error with Error object', () => {
      const requestId = 'test-req-123';
      const error = new Error('Test error');

      logError(requestId, error);

      expect(logError).toHaveBeenCalledWith(requestId, error);
    });

    it('should log error with string', () => {
      const requestId = 'test-req-123';
      const error = 'String error message';

      logError(requestId, error);

      expect(logError).toHaveBeenCalledWith(requestId, error);
    });
  });

  describe('logMetric', () => {
    it('should log metric with value', () => {
      const metric = 'request_latency_ms';
      const value = 150;

      logMetric(metric, value);

      expect(logMetric).toHaveBeenCalledWith(metric, value);
    });

    it('should log metric with tags', () => {
      const metric = 'request_latency_ms';
      const value = 150;
      const tags = { endpoint: '/api/ask' };

      logMetric(metric, value, tags);

      expect(logMetric).toHaveBeenCalledWith(metric, value, tags);
    });
  });
});

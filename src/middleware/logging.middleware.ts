import { Request, Response, NextFunction } from 'express';
import { logHttpRequest } from '../utils/logger';

/**
 * Middleware to log all HTTP requests and responses
 */
export function httpLoggingMiddleware(req: Request, res: Response, next: NextFunction): void {
  const startTime = Date.now();
  const requestId = req.headers['x-request-id'] as string;

  // Log request
  const requestLog = {
    request_id: requestId,
    method: req.method,
    path: req.path,
    query: req.query,
    user_agent: req.get('user-agent'),
    ip: req.ip
  };

  // Capture response
  const originalSend = res.send;
  let responseBody: any;

  res.send = function (body: any): Response {
    responseBody = body;
    return originalSend.call(this, body);
  };

  // Log response when finished
  res.on('finish', () => {
    const durationMs = Date.now() - startTime;

    logHttpRequest(
      requestId,
      req.method,
      req.path,
      res.statusCode,
      durationMs,
      {
        query: Object.keys(req.query).length > 0 ? req.query : undefined,
        user_agent: req.get('user-agent'),
        ip: req.ip,
        response_size: res.get('content-length')
      }
    );
  });

  next();
}

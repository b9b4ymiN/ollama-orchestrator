import { Request, Response, NextFunction } from 'express';
import { logger } from '../utils/logger';

// Simple in-memory rate limiter (for production, use Redis)
const rateLimitStore = new Map<string, { count: number; resetTime: number }>();

export function rateLimiter(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const identifier = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();

    // Get or create rate limit entry
    let entry = rateLimitStore.get(identifier);

    if (!entry || now > entry.resetTime) {
      // Create new entry or reset expired entry
      entry = {
        count: 0,
        resetTime: now + windowMs
      };
      rateLimitStore.set(identifier, entry);
    }

    entry.count++;

    if (entry.count > maxRequests) {
      logger.warn('Rate limit exceeded', {
        identifier,
        count: entry.count,
        limit: maxRequests
      });

      return res.status(429).json({
        status: 'error',
        error: 'Rate limit exceeded',
        retry_after: Math.ceil((entry.resetTime - now) / 1000)
      });
    }

    // Add rate limit headers
    res.setHeader('X-RateLimit-Limit', maxRequests.toString());
    res.setHeader('X-RateLimit-Remaining', (maxRequests - entry.count).toString());
    res.setHeader('X-RateLimit-Reset', entry.resetTime.toString());

    next();
  };
}

export function toolCallRateLimiter(maxCalls: number, windowMs: number) {
  const toolCallStore = new Map<string, { count: number; resetTime: number }>();

  return (req: Request, res: Response, next: NextFunction) => {
    const userId = req.body.user_id;

    if (!userId) {
      return next();
    }

    const now = Date.now();
    let entry = toolCallStore.get(userId);

    if (!entry || now > entry.resetTime) {
      entry = {
        count: 0,
        resetTime: now + windowMs
      };
      toolCallStore.set(userId, entry);
    }

    entry.count++;

    if (entry.count > maxCalls) {
      logger.warn('Tool call rate limit exceeded', {
        user_id: userId,
        count: entry.count,
        limit: maxCalls
      });

      return res.status(429).json({
        status: 'error',
        error: 'Tool call rate limit exceeded',
        retry_after: Math.ceil((entry.resetTime - now) / 1000)
      });
    }

    next();
  };
}

export function requestIdMiddleware(req: Request, res: Response, next: NextFunction) {
  const requestId = req.headers['x-request-id'] as string ||
                    `req-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

  req.headers['x-request-id'] = requestId;
  res.setHeader('X-Request-ID', requestId);

  next();
}

export function errorHandler(err: Error, req: Request, res: Response, next: NextFunction) {
  const requestId = req.headers['x-request-id'] as string;

  logger.error('Unhandled error', {
    request_id: requestId,
    error: err.message,
    stack: err.stack,
    path: req.path,
    method: req.method
  });

  res.status(500).json({
    status: 'error',
    error: 'Internal server error',
    request_id: requestId
  });
}

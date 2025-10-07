import { Request, Response, NextFunction } from 'express';
import { AnyZodObject, ZodError } from 'zod';
import { logger } from '../utils/logger';

export function validateRequest(schema: AnyZodObject) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      await schema.parseAsync(req.body);
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        logger.warn('Request validation failed', {
          path: req.path,
          errors: error.errors
        });

        return res.status(400).json({
          status: 'error',
          error: 'Validation failed',
          details: error.errors.map(err => ({
            path: err.path.join('.'),
            message: err.message
          }))
        });
      }

      next(error);
    }
  };
}

export function validateHeaders(requiredHeaders: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const missingHeaders = requiredHeaders.filter(
      header => !req.headers[header.toLowerCase()]
    );

    if (missingHeaders.length > 0) {
      logger.warn('Missing required headers', {
        path: req.path,
        missing: missingHeaders
      });

      return res.status(400).json({
        status: 'error',
        error: 'Missing required headers',
        details: missingHeaders
      });
    }

    next();
  };
}

import winston from 'winston';
import path from 'path';
import { AuditLog } from '../types';

// Create logger for general application logs
export const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  transports: [
    new winston.transports.File({
      filename: path.join('logs', 'error.log'),
      level: 'error'
    }),
    new winston.transports.File({
      filename: path.join('logs', 'combined.log')
    }),
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.simple()
      )
    })
  ]
});

// Create logger for audit logs
export const auditLogger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  transports: [
    new winston.transports.File({
      filename: path.join('logs', 'audit.log')
    })
  ]
});

export function logAudit(auditLog: AuditLog): void {
  auditLogger.info('audit', auditLog);
}

export function logRequest(requestId: string, message: string, meta?: any): void {
  logger.info(message, { request_id: requestId, ...meta });
}

export function logError(requestId: string, error: Error | string, meta?: any): void {
  const errorMessage = error instanceof Error ? error.message : error;
  const errorStack = error instanceof Error ? error.stack : undefined;

  logger.error(errorMessage, {
    request_id: requestId,
    stack: errorStack,
    ...meta
  });
}

export function logMetric(metric: string, value: number, tags?: Record<string, string>): void {
  logger.info('metric', { metric, value, tags, timestamp: new Date().toISOString() });
}

export function logHttpRequest(
  requestId: string,
  method: string,
  path: string,
  statusCode: number,
  durationMs: number,
  meta?: any
): void {
  logger.info('http_request', {
    request_id: requestId,
    method,
    path,
    status_code: statusCode,
    duration_ms: durationMs,
    ...meta
  });
}

export function logPerformance(
  requestId: string,
  operation: string,
  durationMs: number,
  success: boolean,
  meta?: any
): void {
  logger.info('performance', {
    request_id: requestId,
    operation,
    duration_ms: durationMs,
    success,
    ...meta
  });
}

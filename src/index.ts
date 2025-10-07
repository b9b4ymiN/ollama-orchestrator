import express, { Application } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { config } from './config';
import { logger } from './utils/logger';
import { requestIdMiddleware, rateLimiter, errorHandler } from './middleware/security.middleware';
import apiRoutes from './routes/api.routes';
import mcpRoutes from './routes/mcp.routes';

const app: Application = express();

// Security middleware
app.use(helmet());

// CORS
if (config.server.enable_cors) {
  app.use(cors());
}

// Body parser
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Request ID middleware
app.use(requestIdMiddleware);

// Rate limiting
app.use(
  rateLimiter(
    config.server.rate_limit.max_requests,
    config.server.rate_limit.window_ms
  )
);

// Request logging
app.use((req, res, next) => {
  const requestId = req.headers['x-request-id'] as string;
  logger.info('Incoming request', {
    request_id: requestId,
    method: req.method,
    path: req.path,
    ip: req.ip
  });
  next();
});

// Routes
app.use('/api', apiRoutes);
app.use('/internal/mcp', mcpRoutes);

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    service: 'Ollama Orchestrator API',
    version: '1.0.0',
    status: 'running',
    endpoints: {
      health: 'GET /api/health',
      ask: 'POST /api/ask',
      config: 'GET /api/config',
      mcp_proxy: 'POST /internal/mcp/proxy',
      mcp_tools: 'GET /internal/mcp/tools'
    }
  });
});

// Error handler (must be last)
app.use(errorHandler);

// Start server
const PORT = config.server.port;

app.listen(PORT, () => {
  logger.info(`🚀 Ollama Orchestrator API started on port ${PORT}`);
  logger.info(`📊 Ollama model: ${config.ollama.model}`);
  logger.info(`🔧 Ollama URL: ${config.ollama.base_url}`);
  logger.info(`🛠️  MCP URL: ${config.mcp.base_url}`);
  logger.info(`🔒 Allowed tools: ${config.security.allowed_tools.join(', ')}`);
  logger.info(`⚠️  Approval required tools: ${config.security.require_approval_tools.join(', ')}`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM signal received: closing HTTP server');
  process.exit(0);
});

process.on('SIGINT', () => {
  logger.info('SIGINT signal received: closing HTTP server');
  process.exit(0);
});

export default app;

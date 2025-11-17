import express, { Application } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import swaggerUi from 'swagger-ui-express';
import { config } from './config';
import { swaggerSpec } from './config/swagger';
import { logger } from './utils/logger';
import { requestIdMiddleware, rateLimiter, errorHandler } from './middleware/security.middleware';
import { httpLoggingMiddleware } from './middleware/logging.middleware';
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

// HTTP request/response logging
app.use(httpLoggingMiddleware);

// API Documentation
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
  customCss: '.swagger-ui .topbar { display: none }',
  customSiteTitle: 'Ollama Orchestrator API Docs'
}));

// Swagger JSON endpoint
app.get('/api-docs.json', (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.send(swaggerSpec);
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
    documentation: `http://localhost:${config.server.port}/api-docs`,
    endpoints: {
      health: 'GET /api/health',
      ask: 'POST /api/ask',
      config: 'GET /api/config',
      mcp_proxy: 'POST /internal/mcp/proxy',
      mcp_tools: 'GET /internal/mcp/tools',
      api_docs: 'GET /api-docs',
      swagger_json: 'GET /api-docs.json'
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

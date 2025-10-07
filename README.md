# 🧠 Ollama Orchestrator API

<div align="center">

[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-blue.svg)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-20+-green.svg)](https://nodejs.org/)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Docker](https://img.shields.io/badge/Docker-Ready-brightgreen.svg)](Dockerfile)

</div>

<p align="center">
  <strong>A production-ready TypeScript orchestrator service that bridges user requests, Ollama LLM, and MCP (Model Context Protocol) tool execution.</strong>
</p>

<p align="center">
  Enable LLM-powered applications to safely call external tools while maintaining enterprise-grade security, observability, and reliability.
</p>

---

## 📖 Table of Contents

- [Features](#-features)
- [Architecture](#-architecture)
- [Prerequisites](#-prerequisites)
- [Quick Start](#-quick-start)
- [API Documentation](#-api-endpoints)
- [Configuration](#-configuration)
- [Security](#-security-features)
- [Observability](#-observability)
- [Examples](#-example-workflow)
- [Project Structure](#-project-structure)
- [Development](#-development)
- [Testing](#-testing)
- [Deployment](#-deployment)
- [Error Handling](#-error-handling)
- [Contributing](#-contributing)
- [License](#-license)

## 🌟 Features

- **LLM Integration**: Seamless integration with Ollama for natural language processing
- **Tool Execution**: Safe and controlled execution of MCP tools with allowlist validation
- **Security**: Built-in rate limiting, input sanitization, and approval workflows
- **Observability**: Comprehensive logging, metrics, and audit trails
- **Retry Logic**: Automatic retry with exponential backoff for both Ollama and MCP calls
- **Type Safety**: Full TypeScript implementation with Zod validation
- **Production Ready**: Docker support, health checks, and graceful shutdown

## 🏗️ Architecture

```
User Request → Orchestrator API
                    ↓
              Ollama LLM (parse intent)
                    ↓
              Tool Call Decision?
                    ↓
              MCP Server (execute tool)
                    ↓
              Ollama LLM (finalize response)
                    ↓
              User Response
```

## 📋 Prerequisites

- Node.js 20+ or Docker
- Ollama server running (default: http://localhost:11434)
- MCP server (optional, for tool execution)

## 🚀 Quick Start

### Installation

```bash
# Install dependencies
npm install

# Copy environment configuration
cp .env.example .env

# Edit .env with your settings
```

### Development

```bash
# Run in development mode with hot reload
npm run dev

# Build TypeScript
npm run build

# Run production build
npm start
```

### Docker Deployment

```bash
# Build and run with Docker Compose
docker-compose up -d

# View logs
docker-compose logs -f orchestrator

# Stop services
docker-compose down
```

## 📡 API Endpoints

### POST /api/ask

Main endpoint for processing user requests.

**Request:**
```json
{
  "user_id": "user123",
  "session_id": "session456",
  "prompt": "Get customer profile for customer ID 789",
  "options": {
    "use_context": true,
    "max_tokens": 512,
    "allow_tool_calls": true,
    "temperature": 0.7
  }
}
```

**Response:**
```json
{
  "request_id": "uuid-here",
  "status": "completed",
  "result": {
    "answer": "Customer John Doe is a Gold tier customer with total spend of $10,000",
    "tool_call": {
      "name": "get_customer_profile",
      "args": {"customer_id": 789}
    },
    "tool_result": {
      "name": "John Doe",
      "tier": "Gold",
      "total_spend": 10000
    }
  },
  "meta": {
    "timestamps": {...},
    "latency_ms": 1250
  }
}
```

### POST /internal/mcp/proxy

Internal endpoint for direct MCP tool calls.

**Request:**
```json
{
  "request_id": "uuid-here",
  "tool": "get_customer_profile",
  "args": {"customer_id": 123},
  "user_id": "user123",
  "session_id": "session456"
}
```

**Response:**
```json
{
  "success": true,
  "result": {...},
  "mcp_raw": {...}
}
```

### GET /api/health

Health check endpoint.

**Response:**
```json
{
  "status": "healthy",
  "timestamp": "2025-01-07T10:30:00.000Z",
  "service": "ollama-orchestrator"
}
```

### GET /api/config

Get current configuration (sanitized).

### GET /internal/mcp/tools

Get list of available MCP tools.

## ⚙️ Configuration

All configuration is done via environment variables. See [.env.example](.env.example) for all available options.

### Key Configuration Options

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Server port | 3000 |
| `OLLAMA_BASE_URL` | Ollama server URL | http://localhost:11434 |
| `OLLAMA_MODEL` | LLM model name | gpt-oss-20b |
| `MCP_BASE_URL` | MCP server URL | http://localhost:3001 |
| `ALLOWED_TOOLS` | Comma-separated list of allowed tools | get_customer_profile,search_database,get_weather |
| `REQUIRE_APPROVAL_TOOLS` | Tools requiring human approval | delete_customer,update_payment |
| `MAX_TOOL_CALLS_PER_MINUTE` | Rate limit for tool calls per user | 10 |

## 🔒 Security Features

### Tool Allowlist
Only tools specified in `ALLOWED_TOOLS` can be executed. Any attempt to call unlisted tools will be rejected.

### Human Approval
Tools listed in `REQUIRE_APPROVAL_TOOLS` require human approval before execution (currently returns an error prompting for approval).

### Input Sanitization
All user inputs and tool arguments are sanitized to prevent:
- Prompt injection attacks
- Command injection
- Code injection

### Rate Limiting
- Global rate limiting per IP address
- Per-user tool call rate limiting
- Configurable windows and limits

## 📊 Observability

### Logging
- **Application logs**: `logs/combined.log`
- **Error logs**: `logs/error.log`
- **Audit logs**: `logs/audit.log`

All logs include request IDs for distributed tracing.

### Metrics
The service logs the following metrics:
- `ollama_latency_ms`: Ollama response time
- `mcp_latency_ms`: MCP tool execution time
- `request_latency_ms`: End-to-end request latency

### Audit Trail
Every request is logged with:
- User ID and session ID
- Original prompt
- LLM outputs
- Tool calls and results
- Final response
- Timestamps and latency

## 🧪 Example Workflow

### Direct Answer (No Tool Call)

```bash
curl -X POST http://localhost:3000/api/ask \
  -H "Content-Type: application/json" \
  -d '{
    "user_id": "user1",
    "session_id": "session1",
    "prompt": "What is 2+2?"
  }'
```

**Flow:**
1. Orchestrator receives request
2. Sends prompt to Ollama
3. Ollama returns: `{"answer": "4"}`
4. Response sent to user

### Tool Call Workflow

```bash
curl -X POST http://localhost:3000/api/ask \
  -H "Content-Type: application/json" \
  -d '{
    "user_id": "user1",
    "session_id": "session1",
    "prompt": "Get weather for Bangkok"
  }'
```

**Flow:**
1. Orchestrator receives request
2. Sends prompt to Ollama
3. Ollama returns: `{"tool_call": {"name": "get_weather", "args": {"city": "Bangkok"}}}`
4. Orchestrator validates tool and calls MCP
5. MCP returns: `{"temperature": 32, "condition": "sunny"}`
6. Orchestrator sends result back to Ollama for finalization
7. Ollama returns: `{"answer": "The weather in Bangkok is sunny with a temperature of 32°C"}`
8. Final response sent to user

## 🔧 Project Structure

```
.
├── src/
│   ├── config/           # Configuration management
│   ├── middleware/       # Express middleware (validation, security)
│   ├── routes/           # API route handlers
│   ├── services/         # Business logic (Ollama, MCP, Orchestrator)
│   ├── types/            # TypeScript types and Zod schemas
│   ├── utils/            # Utilities (logger, sanitizer)
│   └── index.ts          # Application entry point
├── logs/                 # Log files (gitignored)
├── tests/                # Test files
├── Dockerfile            # Docker image definition
├── docker-compose.yml    # Docker Compose configuration
├── tsconfig.json         # TypeScript configuration
├── package.json          # Dependencies and scripts
└── README.md             # This file
```

## 🛠️ Development

### Scripts

```bash
# Development with hot reload
npm run dev

# Build TypeScript
npm run build

# Run production build
npm start

# Run tests
npm test

# Lint code
npm run lint

# Format code
npm run format
```

### Adding New Tools

1. Add tool name to `ALLOWED_TOOLS` in `.env`
2. Implement tool in your MCP server
3. If tool modifies data, add to `REQUIRE_APPROVAL_TOOLS`

### Customizing System Prompt

Edit the `systemPrompt` in [src/services/ollama.service.ts](src/services/ollama.service.ts):

```typescript
this.systemPrompt = `Your custom prompt here...`;
```

## 📝 Testing

### Manual Testing

```bash
# Health check
curl http://localhost:3000/api/health

# Simple question (direct answer)
curl -X POST http://localhost:3000/api/ask \
  -H "Content-Type: application/json" \
  -d '{
    "user_id": "test",
    "session_id": "test",
    "prompt": "What is the capital of Thailand?"
  }'

# Tool call request
curl -X POST http://localhost:3000/api/ask \
  -H "Content-Type: application/json" \
  -d '{
    "user_id": "test",
    "session_id": "test",
    "prompt": "Search database for customer 123"
  }'
```

## 🚨 Error Handling

The service handles errors gracefully with:
- Automatic retries with exponential backoff
- Timeout protection
- Detailed error logging
- User-friendly error messages

Common error scenarios:
- **Ollama timeout**: Automatic retry, then 504 error
- **MCP timeout**: Mark as error, return to user
- **Invalid JSON from LLM**: Attempt to parse, fallback to plain text
- **Tool not in allowlist**: Immediate rejection with error message

## 🚢 Deployment

### Production Deployment Checklist

- [ ] Configure environment variables in `.env`
- [ ] Set up HTTPS/TLS certificates
- [ ] Configure firewall rules
- [ ] Set up monitoring and alerting
- [ ] Configure log rotation
- [ ] Set up backup strategy for audit logs
- [ ] Enable mutual TLS for internal MCP calls
- [ ] Review and update security allowlists
- [ ] Configure secrets management (Vault/KMS)
- [ ] Set up CI/CD pipeline

### Docker Production Deployment

```bash
# Build production image
docker build -t ollama-orchestrator:latest .

# Run with production settings
docker run -d \
  --name orchestrator \
  -p 3000:3000 \
  --env-file .env.production \
  -v $(pwd)/logs:/app/logs \
  --restart unless-stopped \
  ollama-orchestrator:latest

# Check health
curl http://localhost:3000/api/health
```

### Kubernetes Deployment

Create a Kubernetes deployment:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: ollama-orchestrator
spec:
  replicas: 3
  selector:
    matchLabels:
      app: orchestrator
  template:
    metadata:
      labels:
        app: orchestrator
    spec:
      containers:
      - name: orchestrator
        image: ollama-orchestrator:latest
        ports:
        - containerPort: 3000
        envFrom:
        - configMapRef:
            name: orchestrator-config
        - secretRef:
            name: orchestrator-secrets
        livenessProbe:
          httpGet:
            path: /api/health
            port: 3000
          initialDelaySeconds: 10
          periodSeconds: 30
        readinessProbe:
          httpGet:
            path: /api/health
            port: 3000
          initialDelaySeconds: 5
          periodSeconds: 10
```

## 🔍 Monitoring

### Key Metrics to Monitor

- **Request Rate**: Requests per second
- **Error Rate**: Failed requests percentage
- **Latency**: P50, P95, P99 response times
- **Tool Call Rate**: Tool executions per minute
- **Ollama Response Time**: LLM inference latency
- **MCP Response Time**: External tool execution time

### Health Check Endpoints

```bash
# Application health
curl http://localhost:3000/api/health

# Service configuration
curl http://localhost:3000/api/config

# Available tools
curl http://localhost:3000/internal/mcp/tools
```

## 🐛 Troubleshooting

### Common Issues

#### Issue: Ollama Connection Refused

```bash
# Check if Ollama is running
curl http://localhost:11434/api/version

# Verify OLLAMA_BASE_URL in .env
echo $OLLAMA_BASE_URL
```

#### Issue: High Latency

1. Check Ollama model performance
2. Review MCP server response times
3. Check network connectivity
4. Review rate limiting settings

#### Issue: Tool Call Failures

1. Verify tool is in ALLOWED_TOOLS
2. Check MCP server logs
3. Validate tool arguments
4. Review security permissions

## 📊 Performance Optimization

### Tips for Better Performance

1. **Use Appropriate Model Size**: Balance between accuracy and speed
2. **Enable Caching**: Cache frequent tool results
3. **Optimize Token Limits**: Set appropriate max_tokens
4. **Connection Pooling**: Use HTTP keep-alive for Ollama/MCP
5. **Load Balancing**: Deploy multiple instances behind a load balancer
6. **Database Indexes**: If using context/memory, index appropriately

## 🔐 Security Best Practices

1. **Never commit `.env` files** with real credentials
2. **Use secrets management** (Vault, AWS Secrets Manager)
3. **Enable HTTPS** in production
4. **Implement authentication** middleware for API endpoints
5. **Regular security audits** of allowed tools
6. **Monitor audit logs** for suspicious activity
7. **Keep dependencies updated** (`npm audit`)
8. **Use mutual TLS** for internal service communication

## 📚 Additional Resources

- [Ollama Documentation](https://ollama.ai/docs)
- [Model Context Protocol (MCP)](https://github.com/modelcontextprotocol)
- [TypeScript Best Practices](https://www.typescriptlang.org/docs/)
- [Express.js Security](https://expressjs.com/en/advanced/best-practice-security.html)
- [Docker Best Practices](https://docs.docker.com/develop/dev-best-practices/)

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🤝 Contributing

We welcome contributions! Please follow these steps:

1. **Fork the repository**
2. **Create a feature branch**: `git checkout -b feature/amazing-feature`
3. **Commit your changes**: `git commit -m 'Add amazing feature'`
4. **Push to the branch**: `git push origin feature/amazing-feature`
5. **Open a Pull Request**

### Contribution Guidelines

- Write clear, descriptive commit messages
- Add tests for new features
- Update documentation as needed
- Follow the existing code style
- Ensure all tests pass before submitting

## 👥 Authors

- **Your Team** - *Initial work*

## 🙏 Acknowledgments

- Ollama team for the excellent LLM runtime
- Model Context Protocol community
- Open source contributors

## 📞 Support

- **Issues**: Open an issue on GitHub
- **Discussions**: Use GitHub Discussions for questions
- **Security Issues**: Report privately via email

---

<div align="center">

**Built with ❤️ using TypeScript, Express, Ollama, and MCP**

⭐ Star us on GitHub if this project helped you!

</div>

import { OrchestratorConfig } from '../types';
import * as dotenv from 'dotenv';

dotenv.config();

export const config: OrchestratorConfig = {
  ollama: {
    base_url: process.env.OLLAMA_BASE_URL || 'http://localhost:11434',
    model: process.env.OLLAMA_MODEL || 'gpt-oss-20b',
    timeout_ms: parseInt(process.env.OLLAMA_TIMEOUT_MS || '30000'),
    retry_count: parseInt(process.env.OLLAMA_RETRY_COUNT || '1')
  },
  mcp: {
    base_url: process.env.MCP_BASE_URL || 'http://localhost:3001',
    timeout_ms: parseInt(process.env.MCP_TIMEOUT_MS || '15000'),
    retry_count: parseInt(process.env.MCP_RETRY_COUNT || '1')
  },
  security: {
    allowed_tools: (process.env.ALLOWED_TOOLS || 'get_customer_profile,search_database,get_weather').split(','),
    require_approval_tools: (process.env.REQUIRE_APPROVAL_TOOLS || 'delete_customer,update_payment').split(','),
    max_tool_calls_per_minute: parseInt(process.env.MAX_TOOL_CALLS_PER_MINUTE || '10')
  },
  server: {
    port: parseInt(process.env.PORT || '3000'),
    enable_cors: process.env.ENABLE_CORS === 'true',
    rate_limit: {
      window_ms: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000'),
      max_requests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100')
    }
  },
  cache: {
    enabled: process.env.CACHE_ENABLED === 'true',
    redis_url: process.env.REDIS_URL || 'redis://localhost:6379',
    default_ttl_seconds: parseInt(process.env.CACHE_TTL_SECONDS || '300')
  }
};

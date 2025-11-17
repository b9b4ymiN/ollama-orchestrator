import { z } from 'zod';

// Request/Response Types
export const AskRequestSchema = z.object({
  user_id: z.string().min(1),
  session_id: z.string().min(1),
  prompt: z.string().min(1).max(10000),
  options: z.object({
    use_context: z.boolean().optional().default(true),
    max_tokens: z.number().int().positive().optional().default(512),
    allow_tool_calls: z.boolean().optional().default(true),
    temperature: z.number().min(0).max(2).optional().default(0.7)
  }).optional().default({})
});

export type AskRequest = z.infer<typeof AskRequestSchema>;

export interface AskResponse {
  request_id: string;
  status: 'completed' | 'pending' | 'error';
  result: {
    answer?: string;
    tool_call?: ToolCall;
    tool_result?: any;
  };
  meta?: {
    timestamps: {
      received: string;
      ollama_start?: string;
      ollama_end?: string;
      mcp_start?: string;
      mcp_end?: string;
      completed: string;
    };
    latency_ms?: number;
  };
  error?: string;
}

// Tool Call Types
export interface ToolCall {
  name: string;
  args: Record<string, any>;
}

export const ToolCallSchema = z.object({
  name: z.string(),
  args: z.record(z.any())
});

// MCP Types
export const MCPProxyRequestSchema = z.object({
  request_id: z.string().uuid(),
  tool: z.string(),
  args: z.record(z.any()),
  user_id: z.string(),
  session_id: z.string()
});

export type MCPProxyRequest = z.infer<typeof MCPProxyRequestSchema>;

export interface MCPProxyResponse {
  success: boolean;
  result?: any;
  mcp_raw?: any;
  error?: string;
}

// Ollama Types
export interface OllamaGenerateRequest {
  model: string;
  prompt: string;
  system?: string;
  options?: {
    temperature?: number;
    top_p?: number;
    top_k?: number;
    num_predict?: number;
  };
  stream?: boolean;
}

export interface OllamaGenerateResponse {
  model: string;
  created_at: string;
  response: string;
  done: boolean;
  context?: number[];
  total_duration?: number;
  load_duration?: number;
  prompt_eval_count?: number;
  eval_count?: number;
}

// LLM Output Types
export interface LLMOutput {
  answer?: string;
  tool_call?: ToolCall;
}

export const LLMOutputSchema = z.union([
  z.object({
    answer: z.string()
  }),
  z.object({
    tool_call: ToolCallSchema
  })
]);

// Config Types
export interface OrchestratorConfig {
  ollama: {
    base_url: string;
    model: string;
    timeout_ms: number;
    retry_count: number;
  };
  mcp: {
    base_url: string;
    timeout_ms: number;
    retry_count: number;
  };
  security: {
    allowed_tools: string[];
    require_approval_tools: string[];
    max_tool_calls_per_minute: number;
  };
  server: {
    port: number;
    enable_cors: boolean;
    rate_limit: {
      window_ms: number;
      max_requests: number;
    };
  };
  cache: {
    enabled: boolean;
    redis_url: string;
    default_ttl_seconds: number;
  };
}

// Audit Log Types
export interface AuditLog {
  request_id: string;
  timestamp: string;
  user_id: string;
  session_id: string;
  prompt: string;
  llm_output?: string;
  tool_calls?: ToolCall[];
  mcp_responses?: any[];
  final_response?: string;
  status: 'success' | 'error';
  error?: string;
  latency_ms?: number;
}

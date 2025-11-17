import axios, { AxiosInstance } from 'axios';
import { config } from '../config';
import { OllamaGenerateRequest, OllamaGenerateResponse, LLMOutput, LLMOutputSchema } from '../types';
import { logger, logError, logMetric } from '../utils/logger';
import { sanitizePrompt } from '../utils/sanitizer';

export class OllamaService {
  private client: AxiosInstance;
  private systemPrompt: string;

  constructor() {
    this.client = axios.create({
      baseURL: config.ollama.base_url,
      timeout: config.ollama.timeout_ms,
      headers: {
        'Content-Type': 'application/json'
      }
    });

    this.systemPrompt = `You are an AI assistant that MUST output valid JSON only.
You have two response modes:

1. Direct Answer Mode - Use when you can answer directly:
   {"answer": "your response here"}

2. Tool Call Mode - Use when you need to call a tool to get information:
   {"tool_call": {"name": "tool_name", "args": {"arg1": "value1"}}}

RULES:
- Output MUST be valid JSON and nothing else
- No markdown, no code blocks, no explanations outside JSON
- Choose ONE mode per response
- Available tools: ${config.security.allowed_tools.join(', ')}
- Only call tools from the available list`;
  }

  async generate(
    prompt: string,
    requestId: string,
    options?: { temperature?: number; max_tokens?: number }
  ): Promise<LLMOutput> {
    const startTime = Date.now();

    try {
      const sanitizedPrompt = sanitizePrompt(prompt);

      const request: OllamaGenerateRequest = {
        model: config.ollama.model,
        prompt: sanitizedPrompt,
        system: this.systemPrompt,
        options: {
          temperature: options?.temperature || 0.7,
          num_predict: options?.max_tokens || 512
        },
        stream: false
      };

      logger.info('Sending request to Ollama', { request_id: requestId, model: config.ollama.model });

      const response = await this.client.post<OllamaGenerateResponse>('/api/generate', request);

      const latency = Date.now() - startTime;
      logMetric('ollama_latency_ms', latency, { request_id: requestId });

      return this.parseResponse(response.data.response, requestId);
    } catch (error) {
      const latency = Date.now() - startTime;
      logError(requestId, error as Error, { service: 'ollama', latency_ms: latency });

      // Retry logic
      if (config.ollama.retry_count > 0) {
        logger.info(`Retrying Ollama request (attempt 1/${config.ollama.retry_count})`, { request_id: requestId });
        return this.retryGenerate(prompt, requestId, options, 1);
      }

      throw new Error(`Ollama service error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  private async retryGenerate(
    prompt: string,
    requestId: string,
    options?: { temperature?: number; max_tokens?: number },
    attempt: number = 1
  ): Promise<LLMOutput> {
    if (attempt > config.ollama.retry_count) {
      throw new Error('Ollama service: Max retries exceeded');
    }

    try {
      // Wait before retry (exponential backoff)
      await new Promise(resolve => setTimeout(resolve, Math.pow(2, attempt) * 1000));

      const sanitizedPrompt = sanitizePrompt(prompt);

      const request: OllamaGenerateRequest = {
        model: config.ollama.model,
        prompt: sanitizedPrompt,
        system: this.systemPrompt,
        options: {
          temperature: options?.temperature || 0.7,
          num_predict: options?.max_tokens || 512
        },
        stream: false
      };

      const response = await this.client.post<OllamaGenerateResponse>('/api/generate', request);
      return this.parseResponse(response.data.response, requestId);
    } catch (error) {
      logError(requestId, error as Error, { service: 'ollama', retry_attempt: attempt });

      if (attempt < config.ollama.retry_count) {
        return this.retryGenerate(prompt, requestId, options, attempt + 1);
      }

      throw error;
    }
  }

  private parseResponse(responseText: string, requestId: string): LLMOutput {
    try {
      // Try to extract JSON from response
      let jsonText = responseText.trim();

      // Remove markdown code blocks if present
      const codeBlockMatch = jsonText.match(/```(?:json)?\s*(\{[\s\S]*\})\s*```/);
      if (codeBlockMatch) {
        jsonText = codeBlockMatch[1];
      }

      // Find JSON object in the response
      const jsonMatch = jsonText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        jsonText = jsonMatch[0];
      }

      const parsed = JSON.parse(jsonText);
      const validated = LLMOutputSchema.parse(parsed);

      logger.info('Successfully parsed Ollama response', { request_id: requestId, has_tool_call: !!validated.tool_call });

      return validated;
    } catch (error) {
      logError(requestId, `Failed to parse Ollama response: ${responseText}`, { service: 'ollama' });

      // If parsing fails, treat as direct answer
      return { answer: responseText };
    }
  }

  async generateWithContext(
    prompt: string,
    context: string,
    requestId: string,
    options?: { temperature?: number; max_tokens?: number }
  ): Promise<LLMOutput> {
    const fullPrompt = `Context:\n${context}\n\nUser Request:\n${prompt}`;
    return this.generate(fullPrompt, requestId, options);
  }

  /**
   * Health check for Ollama service
   */
  async healthCheck(): Promise<{ healthy: boolean; latency_ms?: number; error?: string }> {
    const startTime = Date.now();

    try {
      const response = await this.client.get('/api/tags', { timeout: 5000 });
      const latency = Date.now() - startTime;

      return {
        healthy: response.status === 200,
        latency_ms: latency
      };
    } catch (error) {
      return {
        healthy: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }
}

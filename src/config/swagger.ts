import swaggerJsdoc from 'swagger-jsdoc';
import { config } from './index';

const options: swaggerJsdoc.Options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Ollama Orchestrator API',
      version: '1.0.0',
      description: `
Production-ready orchestrator API that intelligently routes requests between Ollama LLM and MCP tools.

## Features
- LLM integration with Ollama
- Secure tool execution via MCP
- Request validation and sanitization
- Rate limiting and security controls
- Comprehensive logging and metrics
- Redis caching for improved performance
- Conversation context/memory management

## Authentication
Currently no authentication required. In production, implement JWT or API key authentication.
      `,
      contact: {
        name: 'API Support',
        email: 'support@example.com'
      },
      license: {
        name: 'MIT',
        url: 'https://opensource.org/licenses/MIT'
      }
    },
    servers: [
      {
        url: `http://localhost:${config.server.port}`,
        description: 'Development server'
      },
      {
        url: 'https://api.example.com',
        description: 'Production server'
      }
    ],
    components: {
      schemas: {
        AskRequest: {
          type: 'object',
          required: ['user_id', 'session_id', 'prompt'],
          properties: {
            user_id: {
              type: 'string',
              description: 'Unique identifier for the user',
              example: 'user-123'
            },
            session_id: {
              type: 'string',
              description: 'Session identifier for conversation context',
              example: 'session-abc-456'
            },
            prompt: {
              type: 'string',
              description: 'User prompt or question',
              minLength: 1,
              maxLength: 10000,
              example: 'What is the weather today?'
            },
            options: {
              type: 'object',
              properties: {
                use_context: {
                  type: 'boolean',
                  default: true,
                  description: 'Whether to use conversation context'
                },
                max_tokens: {
                  type: 'integer',
                  default: 512,
                  description: 'Maximum tokens in response'
                },
                allow_tool_calls: {
                  type: 'boolean',
                  default: true,
                  description: 'Allow LLM to call external tools'
                },
                temperature: {
                  type: 'number',
                  minimum: 0,
                  maximum: 2,
                  default: 0.7,
                  description: 'LLM temperature (creativity)'
                }
              }
            }
          }
        },
        AskResponse: {
          type: 'object',
          properties: {
            request_id: {
              type: 'string',
              format: 'uuid',
              description: 'Unique request identifier'
            },
            status: {
              type: 'string',
              enum: ['completed', 'pending', 'error'],
              description: 'Request status'
            },
            result: {
              type: 'object',
              properties: {
                answer: {
                  type: 'string',
                  description: 'LLM response'
                },
                tool_call: {
                  type: 'object',
                  properties: {
                    name: {
                      type: 'string',
                      description: 'Tool name'
                    },
                    args: {
                      type: 'object',
                      description: 'Tool arguments'
                    }
                  }
                },
                tool_result: {
                  type: 'object',
                  description: 'Result from tool execution'
                }
              }
            },
            meta: {
              type: 'object',
              properties: {
                timestamps: {
                  type: 'object',
                  description: 'Request timing information'
                },
                latency_ms: {
                  type: 'number',
                  description: 'Total request latency in milliseconds'
                },
                cached: {
                  type: 'boolean',
                  description: 'Whether response was served from cache'
                }
              }
            },
            error: {
              type: 'string',
              description: 'Error message if status is error'
            }
          }
        },
        HealthResponse: {
          type: 'object',
          properties: {
            status: {
              type: 'string',
              enum: ['healthy', 'degraded', 'unhealthy'],
              description: 'Overall system health'
            },
            timestamp: {
              type: 'string',
              format: 'date-time',
              description: 'Health check timestamp'
            },
            service: {
              type: 'string',
              description: 'Service name'
            },
            version: {
              type: 'string',
              description: 'Service version'
            },
            components: {
              type: 'object',
              properties: {
                ollama: {
                  type: 'object',
                  properties: {
                    status: {
                      type: 'string',
                      enum: ['healthy', 'unhealthy']
                    },
                    latency_ms: {
                      type: 'number'
                    },
                    error: {
                      type: 'string'
                    },
                    url: {
                      type: 'string'
                    },
                    model: {
                      type: 'string'
                    }
                  }
                },
                mcp: {
                  type: 'object',
                  properties: {
                    status: {
                      type: 'string',
                      enum: ['healthy', 'unhealthy']
                    },
                    latency_ms: {
                      type: 'number'
                    },
                    error: {
                      type: 'string'
                    },
                    url: {
                      type: 'string'
                    }
                  }
                },
                cache: {
                  type: 'object',
                  properties: {
                    enabled: {
                      type: 'boolean'
                    },
                    status: {
                      type: 'string',
                      enum: ['healthy', 'unhealthy', 'disabled']
                    }
                  }
                }
              }
            }
          }
        },
        ConfigResponse: {
          type: 'object',
          properties: {
            ollama: {
              type: 'object',
              properties: {
                model: {
                  type: 'string',
                  description: 'Ollama model name'
                },
                base_url: {
                  type: 'string',
                  description: 'Ollama server URL'
                }
              }
            },
            security: {
              type: 'object',
              properties: {
                allowed_tools: {
                  type: 'array',
                  items: {
                    type: 'string'
                  },
                  description: 'List of allowed tools'
                },
                require_approval_tools: {
                  type: 'array',
                  items: {
                    type: 'string'
                  },
                  description: 'Tools requiring human approval'
                }
              }
            }
          }
        },
        Error: {
          type: 'object',
          properties: {
            error: {
              type: 'string',
              description: 'Error message'
            },
            request_id: {
              type: 'string',
              description: 'Request identifier for debugging'
            }
          }
        }
      }
    },
    tags: [
      {
        name: 'Core',
        description: 'Main API endpoints for LLM interactions'
      },
      {
        name: 'System',
        description: 'System health and configuration endpoints'
      },
      {
        name: 'MCP',
        description: 'Internal MCP tool endpoints'
      }
    ]
  },
  apis: ['./src/routes/*.ts']
};

export const swaggerSpec = swaggerJsdoc(options);

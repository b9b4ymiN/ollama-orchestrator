import { cacheService } from './cache.service';
import { logger } from '../utils/logger';

/**
 * Session Service for managing conversation context and memory
 */

export interface ConversationMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  metadata?: Record<string, any>;
}

export interface SessionContext {
  session_id: string;
  user_id: string;
  messages: ConversationMessage[];
  created_at: string;
  updated_at: string;
  metadata?: Record<string, any>;
}

export class SessionService {
  private readonly SESSION_TTL_SECONDS = 3600; // 1 hour
  private readonly MAX_MESSAGES_PER_SESSION = 50; // Limit to prevent memory bloat

  /**
   * Get session context
   */
  async getSession(sessionId: string): Promise<SessionContext | null> {
    try {
      const cacheKey = this.getSessionKey(sessionId);
      const session = await cacheService.get<SessionContext>(cacheKey);

      if (session) {
        logger.info('Session retrieved', { session_id: sessionId });
      }

      return session;
    } catch (error) {
      logger.error('Failed to get session', {
        session_id: sessionId,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      return null;
    }
  }

  /**
   * Create a new session
   */
  async createSession(sessionId: string, userId: string): Promise<SessionContext> {
    const session: SessionContext = {
      session_id: sessionId,
      user_id: userId,
      messages: [],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    await this.saveSession(session);
    logger.info('Session created', { session_id: sessionId, user_id: userId });

    return session;
  }

  /**
   * Add message to session
   */
  async addMessage(
    sessionId: string,
    userId: string,
    role: 'user' | 'assistant' | 'system',
    content: string,
    metadata?: Record<string, any>
  ): Promise<SessionContext> {
    let session = await this.getSession(sessionId);

    // Create session if it doesn't exist
    if (!session) {
      session = await this.createSession(sessionId, userId);
    }

    const message: ConversationMessage = {
      role,
      content,
      timestamp: new Date().toISOString(),
      metadata
    };

    session.messages.push(message);

    // Trim old messages if exceeding limit
    if (session.messages.length > this.MAX_MESSAGES_PER_SESSION) {
      const excessCount = session.messages.length - this.MAX_MESSAGES_PER_SESSION;
      session.messages = session.messages.slice(excessCount);
      logger.info('Trimmed old messages from session', {
        session_id: sessionId,
        trimmed_count: excessCount
      });
    }

    session.updated_at = new Date().toISOString();
    await this.saveSession(session);

    logger.info('Message added to session', {
      session_id: sessionId,
      role,
      message_count: session.messages.length
    });

    return session;
  }

  /**
   * Get conversation context as a formatted string
   */
  async getConversationContext(sessionId: string, maxMessages?: number): Promise<string> {
    const session = await this.getSession(sessionId);

    if (!session || session.messages.length === 0) {
      return '';
    }

    // Get last N messages
    const messages = maxMessages
      ? session.messages.slice(-maxMessages)
      : session.messages;

    // Format as conversation history
    const contextLines = messages.map(msg => {
      return `${msg.role.toUpperCase()}: ${msg.content}`;
    });

    return contextLines.join('\n');
  }

  /**
   * Clear session
   */
  async clearSession(sessionId: string): Promise<boolean> {
    try {
      const cacheKey = this.getSessionKey(sessionId);
      const deleted = await cacheService.delete(cacheKey);

      if (deleted) {
        logger.info('Session cleared', { session_id: sessionId });
      }

      return deleted;
    } catch (error) {
      logger.error('Failed to clear session', {
        session_id: sessionId,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      return false;
    }
  }

  /**
   * Clear all sessions for a user
   */
  async clearUserSessions(userId: string): Promise<number> {
    try {
      const pattern = `session:*:${userId}`;
      const deletedCount = await cacheService.deletePattern(pattern);

      logger.info('User sessions cleared', {
        user_id: userId,
        deleted_count: deletedCount
      });

      return deletedCount;
    } catch (error) {
      logger.error('Failed to clear user sessions', {
        user_id: userId,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      return 0;
    }
  }

  /**
   * Get session statistics
   */
  async getSessionStats(sessionId: string): Promise<Record<string, any> | null> {
    const session = await this.getSession(sessionId);

    if (!session) {
      return null;
    }

    const userMessages = session.messages.filter(m => m.role === 'user').length;
    const assistantMessages = session.messages.filter(m => m.role === 'assistant').length;
    const totalMessages = session.messages.length;

    return {
      session_id: sessionId,
      user_id: session.user_id,
      created_at: session.created_at,
      updated_at: session.updated_at,
      total_messages: totalMessages,
      user_messages: userMessages,
      assistant_messages: assistantMessages,
      duration_minutes: this.calculateSessionDuration(session.created_at, session.updated_at)
    };
  }

  /**
   * Save session to cache
   */
  private async saveSession(session: SessionContext): Promise<void> {
    const cacheKey = this.getSessionKey(session.session_id);
    await cacheService.set(cacheKey, session, this.SESSION_TTL_SECONDS);
  }

  /**
   * Generate cache key for session
   */
  private getSessionKey(sessionId: string): string {
    return `session:${sessionId}`;
  }

  /**
   * Calculate session duration in minutes
   */
  private calculateSessionDuration(createdAt: string, updatedAt: string): number {
    const created = new Date(createdAt).getTime();
    const updated = new Date(updatedAt).getTime();
    return Math.round((updated - created) / 1000 / 60);
  }
}

// Export singleton instance
export const sessionService = new SessionService();

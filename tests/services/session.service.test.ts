import { SessionService } from '../../src/services/session.service';

describe('SessionService', () => {
  let sessionService: SessionService;

  beforeEach(() => {
    sessionService = new SessionService();
  });

  describe('getSession', () => {
    it('should return null for non-existent session', async () => {
      const result = await sessionService.getSession('non-existent-session');
      expect(result).toBeNull();
    });
  });

  describe('createSession', () => {
    it('should create a new session with correct structure', async () => {
      const sessionId = 'test-session-123';
      const userId = 'test-user-456';

      const session = await sessionService.createSession(sessionId, userId);

      expect(session).toMatchObject({
        session_id: sessionId,
        user_id: userId,
        messages: []
      });
      expect(session.created_at).toBeDefined();
      expect(session.updated_at).toBeDefined();
    });
  });

  describe('getConversationContext', () => {
    it('should return empty string for non-existent session', async () => {
      const context = await sessionService.getConversationContext('non-existent');
      expect(context).toBe('');
    });
  });
});

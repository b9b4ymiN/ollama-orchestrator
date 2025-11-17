import { sanitizePrompt, sanitizeToolArgs } from '../../src/utils/sanitizer';

describe('Sanitizer Utils', () => {
  describe('sanitizePrompt', () => {
    it('should return prompt as-is for safe input', () => {
      const prompt = 'What is the weather today?';
      const sanitized = sanitizePrompt(prompt);
      expect(sanitized).toBe(prompt);
    });

    it('should handle empty string', () => {
      const prompt = '';
      const sanitized = sanitizePrompt(prompt);
      expect(sanitized).toBe('');
    });

    it('should handle special characters', () => {
      const prompt = 'Hello! How are you? I am fine.';
      const sanitized = sanitizePrompt(prompt);
      expect(sanitized).toBe(prompt);
    });

    it('should preserve whitespace', () => {
      const prompt = 'Line 1\nLine 2\tTabbed';
      const sanitized = sanitizePrompt(prompt);
      expect(sanitized).toBe(prompt);
    });
  });

  describe('sanitizeToolArgs', () => {
    it('should sanitize simple object', () => {
      const args = { name: 'John', age: 30 };
      const sanitized = sanitizeToolArgs(args);
      expect(sanitized).toEqual(args);
    });

    it('should handle nested objects', () => {
      const args = {
        user: { name: 'John', age: 30 },
        location: { city: 'NYC', country: 'USA' }
      };
      const sanitized = sanitizeToolArgs(args);
      expect(sanitized).toEqual(args);
    });

    it('should handle arrays', () => {
      const args = {
        items: ['apple', 'banana', 'orange'],
        numbers: [1, 2, 3]
      };
      const sanitized = sanitizeToolArgs(args);
      expect(sanitized).toEqual(args);
    });

    it('should handle empty object', () => {
      const args = {};
      const sanitized = sanitizeToolArgs(args);
      expect(sanitized).toEqual({});
    });
  });
});

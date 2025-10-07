/**
 * Sanitize user input to prevent prompt injection attacks
 */
export function sanitizePrompt(prompt: string): string {
  // Remove potential injection patterns
  let sanitized = prompt
    // Remove system role injection attempts
    .replace(/\bSYSTEM:\s*/gi, '')
    .replace(/\bASSISTANT:\s*/gi, '')
    .replace(/\bUSER:\s*/gi, '')
    // Remove JSON injection attempts in plain text
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/gi, '')
    // Limit excessive newlines
    .replace(/\n{4,}/g, '\n\n\n');

  // Trim and limit length
  sanitized = sanitized.trim();

  return sanitized;
}

/**
 * Sanitize tool arguments to prevent code injection
 */
export function sanitizeToolArgs(args: Record<string, any>): Record<string, any> {
  const sanitized: Record<string, any> = {};

  for (const [key, value] of Object.entries(args)) {
    if (typeof value === 'string') {
      // Remove potential command injection patterns
      sanitized[key] = value
        .replace(/[;&|`$()]/g, '')
        .trim();
    } else if (typeof value === 'object' && value !== null) {
      // Recursively sanitize nested objects
      sanitized[key] = Array.isArray(value)
        ? value.map(v => typeof v === 'string' ? sanitizeToolArgs({ v }).v : v)
        : sanitizeToolArgs(value);
    } else {
      sanitized[key] = value;
    }
  }

  return sanitized;
}

/**
 * Escape special characters for safe inclusion in prompts
 */
export function escapeForPrompt(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t');
}

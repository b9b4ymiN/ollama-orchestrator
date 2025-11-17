import { CacheService } from '../../src/services/cache.service';

describe('CacheService', () => {
  let cacheService: CacheService;

  beforeEach(() => {
    cacheService = new CacheService();
  });

  describe('get', () => {
    it('should return null when cache is disabled', async () => {
      const result = await cacheService.get('test-key');
      expect(result).toBeNull();
    });
  });

  describe('set', () => {
    it('should return false when cache is disabled', async () => {
      const result = await cacheService.set('test-key', { data: 'test' });
      expect(result).toBe(false);
    });
  });

  describe('delete', () => {
    it('should return false when cache is disabled', async () => {
      const result = await cacheService.delete('test-key');
      expect(result).toBe(false);
    });
  });

  describe('isHealthy', () => {
    it('should return false when cache is not connected', () => {
      const result = cacheService.isHealthy();
      expect(result).toBe(false);
    });
  });
});

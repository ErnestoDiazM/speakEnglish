import { Logger } from '@nestjs/common';
import { resolveClientHashSecret } from './client-hash-secret';

describe('resolveClientHashSecret', () => {
  let warn: jest.SpyInstance;

  beforeEach(() => {
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  afterEach(() => {
    warn.mockRestore();
  });

  it('returns the configured secret without warning', () => {
    expect(resolveClientHashSecret('c'.repeat(32))).toBe('c'.repeat(32));
    expect(warn).not.toHaveBeenCalled();
  });

  it('generates a random 32-byte key per call and warns once, without printing it', () => {
    const first = resolveClientHashSecret(undefined);
    const second = resolveClientHashSecret(undefined);

    expect(first).toMatch(/^[0-9a-f]{64}$/);
    expect(second).not.toBe(first);
    expect(warn).toHaveBeenCalledTimes(2);
    expect(String(warn.mock.calls[0]?.[0])).not.toContain(first);
  });
});

import { DEFAULT_QUOTA_LIMITS, resolveQuotaLimits } from './quota-limits';
import { ANY_MODEL } from './quota.domain';
import { QuotaStoreUnavailableError } from './quota.errors';
import type { QuotaRepository } from './quota.repository';
import { QuotaService } from './quota.service';

const GROQ_MODEL = 'openai/gpt-oss-20b';

describe('QuotaService', () => {
  let repository: { tryReserve: jest.Mock; settle: jest.Mock; deleteBefore: jest.Mock };

  const build = (overrides?: string, clientAudioSeconds?: number): QuotaService =>
    new QuotaService(
      repository as unknown as QuotaRepository,
      resolveQuotaLimits(overrides, undefined, clientAudioSeconds),
    );

  beforeEach(() => {
    repository = {
      tryReserve: jest.fn().mockResolvedValue(true),
      settle: jest.fn(),
      deleteBefore: jest.fn().mockResolvedValue(4),
    };
    jest.useFakeTimers().setSystemTime(new Date('2026-03-10T03:00:00.000Z'));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('reserves within budget and returns a ticket', async () => {
    const ticket = await build().reserve('groq', GROQ_MODEL, 'REQUESTS', 1);

    expect(ticket).toEqual({
      provider: 'groq',
      model: GROQ_MODEL,
      metric: 'REQUESTS',
      day: '2026-03-10',
      amount: 1,
    });
    expect(repository.tryReserve).toHaveBeenCalledWith(
      expect.objectContaining({ limit: DEFAULT_QUOTA_LIMITS[`groq:${GROQ_MODEL}:REQUESTS`] }),
    );
  });

  it('returns null when the repository refuses the reservation', async () => {
    repository.tryReserve.mockResolvedValue(false);

    await expect(build().reserve('groq', GROQ_MODEL, 'REQUESTS', 1)).resolves.toBeNull();
  });

  it('does not reserve when no limit is configured (fail closed)', async () => {
    await expect(build().reserve('gemini', 'unknown-model', 'REQUESTS', 1)).resolves.toBeNull();
    await expect(
      build().reserve('gemini', 'gemini-3.5-flash-lite', 'AUDIO_SECONDS', 1),
    ).resolves.toBeNull();
    expect(repository.tryReserve).not.toHaveBeenCalled();
  });

  it('does not reserve when the limit is overridden to zero', async () => {
    const service = build(`{"groq:${GROQ_MODEL}:REQUESTS":0}`);

    await expect(service.reserve('groq', GROQ_MODEL, 'REQUESTS', 1)).resolves.toBeNull();
    expect(repository.tryReserve).not.toHaveBeenCalled();
  });

  it('uses the override limit instead of the default', async () => {
    await build(`{"groq:${GROQ_MODEL}:REQUESTS":5}`).reserve('groq', GROQ_MODEL, 'REQUESTS', 1);

    expect(repository.tryReserve).toHaveBeenCalledWith(expect.objectContaining({ limit: 5 }));
  });

  it('computes the day in each provider reset time zone', async () => {
    // 03:00 UTC is still the previous day in Los Angeles.
    const gemini = await build().reserve('gemini', 'gemini-3.5-flash-lite', 'REQUESTS', 1);
    const openrouter = await build().reserve('openrouter', ANY_MODEL, 'REQUESTS', 1);

    expect(gemini?.day).toBe('2026-03-09');
    expect(openrouter?.day).toBe('2026-03-10');
  });

  it('fails closed with a 503 error when the store fails', async () => {
    repository.tryReserve.mockRejectedValue(new Error('connection refused'));

    await expect(build().reserve('groq', GROQ_MODEL, 'REQUESTS', 1)).rejects.toBeInstanceOf(
      QuotaStoreUnavailableError,
    );
  });

  it.each([0, -1, 1.5])('rejects the invalid amount %s', async (amount) => {
    await expect(build().reserve('groq', GROQ_MODEL, 'TOKENS', amount)).rejects.toThrow(RangeError);
  });

  it('settles with the reserved amount and the real, non-negative consumption', async () => {
    const service = build();
    const ticket = await service.reserve('groq', GROQ_MODEL, 'TOKENS', 500);

    await service.settle(ticket!, 320.4);
    await service.settle(ticket!, -5);

    expect(repository.settle).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ reserved: 500, consumed: 320 }),
    );
    expect(repository.settle).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ reserved: 500, consumed: 0 }),
    );
  });

  it('reserves per client hash against the shared wildcard limit, on the UTC day', async () => {
    const service = build(undefined, 600);

    const ticket = await service.reserve('client', 'abcdef0123456789', 'AUDIO_SECONDS', 30);

    expect(ticket).toMatchObject({
      provider: 'client',
      model: 'abcdef0123456789',
      day: '2026-03-10',
    });
    expect(repository.tryReserve).toHaveBeenCalledWith(
      expect.objectContaining({ model: 'abcdef0123456789', limit: 600 }),
    );
  });

  it('refuses client reservations when the client cap is not configured (fail closed)', async () => {
    await expect(
      build().reserve('client', 'abcdef0123456789', 'AUDIO_SECONDS', 30),
    ).resolves.toBeNull();
    expect(repository.tryReserve).not.toHaveBeenCalled();
  });

  it('settles a consumption above the reservation as is', async () => {
    const service = build();
    const ticket = await service.reserve('groq', GROQ_MODEL, 'TOKENS', 30);

    await service.settle(ticket!, 46);

    expect(repository.settle).toHaveBeenCalledWith(
      expect.objectContaining({ reserved: 30, consumed: 46 }),
    );
  });

  it('does not propagate store errors when settling', async () => {
    const service = build();
    const ticket = await service.reserve('groq', GROQ_MODEL, 'TOKENS', 10);
    repository.settle.mockRejectedValue(new Error('down'));

    await expect(service.settle(ticket!, 10)).resolves.toBeUndefined();
  });

  it('purges usage rows older than N days (UTC) through the repository', async () => {
    await expect(build().purgeOlderThan(3)).resolves.toBe(4);

    expect(repository.deleteBefore).toHaveBeenCalledWith('2026-03-07');
  });

  it('fails with a 503 error when the purge cannot reach the store', async () => {
    repository.deleteBefore.mockRejectedValue(new Error('connection refused'));

    await expect(build().purgeOlderThan(3)).rejects.toBeInstanceOf(QuotaStoreUnavailableError);
  });
});

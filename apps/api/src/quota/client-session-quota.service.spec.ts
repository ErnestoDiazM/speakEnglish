import { hashClientKey } from '../common/client-tracker';
import { ClientSessionQuotaService } from './client-session-quota.service';
import type { QuotaService } from './quota.service';

const SECRET = 'a'.repeat(32);
const CLIENT = '203.0.113.7';
const TICKET = { provider: 'client', model: 'h', metric: 'SESSIONS', day: 'd', amount: 1 } as const;

describe('ClientSessionQuotaService', () => {
  const build = (ticket: typeof TICKET | null) => {
    const quota = { reserve: jest.fn(async () => ticket), settle: jest.fn(async () => undefined) };
    return {
      quota,
      service: new ClientSessionQuotaService(quota as unknown as QuotaService, SECRET),
    };
  };

  it('reserves 1 SESSIONS under the client hash, never the IP', async () => {
    const { quota, service } = build(TICKET);

    await expect(service.reserve(CLIENT)).resolves.toBe(TICKET);

    expect(quota.reserve).toHaveBeenCalledWith(
      'client',
      hashClientKey(CLIENT, SECRET),
      'SESSIONS',
      1,
    );
    expect(JSON.stringify(quota.reserve.mock.calls)).not.toContain(CLIENT);
  });

  it('answers 429 CLIENT_DAILY_LIMIT with Retry-After until the UTC reset when spent', async () => {
    const { service } = build(null);

    const error = await service.reserve(CLIENT).catch((e: unknown) => e);

    expect(error).toMatchObject({ status: 429, code: 'CLIENT_DAILY_LIMIT' });
    const retryAfter = (error as { retryAfter: number }).retryAfter;
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(86_400);
  });

  it.each([
    [true, 1],
    [false, 0],
  ])('settles created=%s consuming %i', async (created, consumed) => {
    const { quota, service } = build(TICKET);

    await service.settle(TICKET, created);

    expect(quota.settle).toHaveBeenCalledWith(TICKET, consumed);
  });
});

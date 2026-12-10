import { hashClientKey } from '../common/client-tracker';
import { AllProvidersExhaustedError } from '../llm/llm.errors';
import { ClientTextQuotaService } from './client-text-quota.service';
import type { QuotaService } from './quota.service';

const SECRET = 'a'.repeat(32);
const CLIENT = '203.0.113.7';
const TICKET = { provider: 'client', model: 'h', metric: 'REQUESTS', day: 'd', amount: 1 } as const;

describe('ClientTextQuotaService', () => {
  const build = (ticket: typeof TICKET | null) => {
    const quota = { reserve: jest.fn(async () => ticket), settle: jest.fn(async () => undefined) };
    return { quota, service: new ClientTextQuotaService(quota as unknown as QuotaService, SECRET) };
  };

  it('reserves 1 REQUESTS under the client hash, never the IP', async () => {
    const { quota, service } = build(TICKET);

    await expect(service.reserve(CLIENT)).resolves.toBe(TICKET);

    expect(quota.reserve).toHaveBeenCalledWith(
      'client',
      hashClientKey(CLIENT, SECRET),
      'REQUESTS',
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
    ['success', undefined, 1],
    ['a stream failure', new Error('boom'), 1],
    ['all providers exhausted', new AllProvidersExhaustedError(30), 0],
  ])('settles after %s consuming %i', async (_name, failure, consumed) => {
    const { quota, service } = build(TICKET);

    await service.settle(TICKET, failure);

    expect(quota.settle).toHaveBeenCalledWith(TICKET, consumed);
  });

  it('releases a reservation without consuming anything', async () => {
    const { quota, service } = build(TICKET);

    await service.release(TICKET);

    expect(quota.settle).toHaveBeenCalledWith(TICKET, 0);
  });
});

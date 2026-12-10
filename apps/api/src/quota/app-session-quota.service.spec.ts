import { AllProvidersExhaustedError } from '../llm/llm.errors';
import { AppSessionQuotaService } from './app-session-quota.service';
import type { QuotaService } from './quota.service';

const TICKET = { provider: 'app', model: '*', metric: 'SESSIONS', day: 'd', amount: 1 } as const;

describe('AppSessionQuotaService', () => {
  const build = (ticket: typeof TICKET | null) => {
    const quota = { reserve: jest.fn(async () => ticket), settle: jest.fn(async () => undefined) };
    return { quota, service: new AppSessionQuotaService(quota as unknown as QuotaService) };
  };

  it('reserves 1 app-wide SESSIONS', async () => {
    const { quota, service } = build(TICKET);

    await expect(service.reserve()).resolves.toBe(TICKET);

    expect(quota.reserve).toHaveBeenCalledWith('app', '*', 'SESSIONS', 1);
  });

  it('throws AllProvidersExhaustedError (429 QUOTA_EXHAUSTED) with the seconds to the reset when spent', async () => {
    const { service } = build(null);

    const error = await service.reserve().catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AllProvidersExhaustedError);
    const retryAfter = (error as AllProvidersExhaustedError).retryAfter;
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

import { secondsUntilQuotaReset } from './quota.domain';

describe('secondsUntilQuotaReset', () => {
  it('counts to midnight UTC for UTC providers', () => {
    expect(secondsUntilQuotaReset('groq', new Date('2026-03-10T22:30:00Z'))).toBe(5400);
  });

  it('counts to midnight in Los Angeles for Gemini', () => {
    // 03:00 UTC is 20:00 (PDT, after the March DST switch) the previous day: 4 h left.
    expect(secondsUntilQuotaReset('gemini', new Date('2026-03-20T03:00:00Z'))).toBe(4 * 3600);
  });

  it('counts to midnight UTC for the client cap', () => {
    expect(secondsUntilQuotaReset('client', new Date('2026-03-10T22:30:00Z'))).toBe(5400);
  });

  it('never returns zero at the exact day change', () => {
    expect(secondsUntilQuotaReset('app', new Date('2026-03-10T00:00:00Z'))).toBe(86_400);
  });
});

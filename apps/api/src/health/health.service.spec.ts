import { HealthService } from './health.service';

describe('HealthService', () => {
  const service = new HealthService();

  afterEach(() => {
    jest.useRealTimers();
  });

  it('reports the current time and a non-negative uptime', () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-01-02T03:04:05.000Z'));

    const snapshot = service.check();

    expect(snapshot.checkedAt.toISOString()).toBe('2026-01-02T03:04:05.000Z');
    expect(snapshot.uptimeSeconds).toBeGreaterThanOrEqual(0);
  });
});

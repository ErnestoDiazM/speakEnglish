import type { QuotaService } from '../quota/quota.service';
import { RetentionService } from './retention.service';
import type { SessionRepository } from './session.repository';
import { RETENTION_INTERVAL_MS } from './sessions.constants';

const NOW = new Date('2026-12-10T12:00:00.000Z');

function build(enabled = true) {
  const sessions = { deleteStale: jest.fn(async () => 2) };
  const quota = { purgeOlderThan: jest.fn(async () => 5) };
  const service = new RetentionService(
    sessions as unknown as SessionRepository,
    quota as unknown as QuotaService,
    { enabled, sessionRetentionDays: 7 },
  );
  return { service, sessions, quota };
}

describe('RetentionService', () => {
  beforeEach(() => jest.useFakeTimers().setSystemTime(NOW));
  afterEach(() => jest.useRealTimers());

  it('deletes sessions older than the retention days and quota rows older than 3 days', async () => {
    const { service, sessions, quota } = build();

    await service.purge(NOW);

    expect(sessions.deleteStale).toHaveBeenCalledWith(new Date('2026-12-03T12:00:00.000Z'));
    expect(quota.purgeOlderThan).toHaveBeenCalledWith(3, NOW);
  });

  it('logs counts only and never throws when a run fails', async () => {
    const { service, sessions } = build();
    const logged: string[] = [];
    const logger = (service as unknown as { logger: Record<string, (m: string) => void> }).logger;
    logger.log = (m) => logged.push(m);
    logger.warn = (m) => logged.push(m);

    await service.purge(NOW);
    sessions.deleteStale.mockRejectedValueOnce(new Error('postgres://user:pass@host leaked'));
    await expect(service.purge(NOW)).resolves.toBeUndefined();

    expect(logged).toEqual([
      'retention sessionsDeleted=2 quotaRowsDeleted=5',
      'retention run failed error=Error',
    ]);
  });

  it('runs at boot and every 6 hours, and stops on shutdown', async () => {
    const { service, sessions } = build();

    service.onApplicationBootstrap();
    await jest.advanceTimersByTimeAsync(0);
    expect(sessions.deleteStale).toHaveBeenCalledTimes(1);

    await jest.advanceTimersByTimeAsync(RETENTION_INTERVAL_MS);
    expect(sessions.deleteStale).toHaveBeenCalledTimes(2);

    service.onApplicationShutdown();
    await jest.advanceTimersByTimeAsync(RETENTION_INTERVAL_MS * 2);
    expect(sessions.deleteStale).toHaveBeenCalledTimes(2);
  });

  it('does nothing when disabled', async () => {
    const { service, sessions } = build(false);

    service.onApplicationBootstrap();
    await jest.advanceTimersByTimeAsync(RETENTION_INTERVAL_MS * 2);

    expect(sessions.deleteStale).not.toHaveBeenCalled();
  });

  it('does not keep the process alive (unref)', () => {
    const { service } = build();
    const unref = jest.spyOn(global, 'setInterval');

    service.onApplicationBootstrap();
    const timer = unref.mock.results[0]?.value as NodeJS.Timeout;

    expect(timer.hasRef()).toBe(false);
    service.onApplicationShutdown();
  });
});

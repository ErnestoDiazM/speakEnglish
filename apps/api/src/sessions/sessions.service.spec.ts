import type { AppSessionQuotaService } from '../quota/app-session-quota.service';
import type { ClientSessionQuotaService } from '../quota/client-session-quota.service';
import { SessionsService } from './sessions.service';
import type { SessionRepository } from './session.repository';
import { hashSessionToken } from './session-token';
import type { SessionRecord } from './session.types';

const CLIENT = '203.0.113.7';
const TICKET = { provider: 'client', model: 'h', metric: 'SESSIONS', day: 'd', amount: 1 };
const APP_TICKET = { provider: 'app', model: '*', metric: 'SESSIONS', day: 'd', amount: 1 };
const SESSION_ID = '2f3f6c0e-3a6b-4a54-9f0e-6f2a3b1d4c5e';

const record = (overrides: Partial<SessionRecord> = {}): SessionRecord => ({
  id: SESSION_ID,
  scenario: 'restaurant',
  level: 'B1',
  endedAt: null,
  summary: null,
  turnCount: 0,
  ...overrides,
});

function build(options: { found?: SessionRecord | null; createFails?: boolean } = {}) {
  const repository = {
    create: jest.fn(async () => {
      if (options.createFails) throw new Error('db down');
      return SESSION_ID;
    }),
    findAuthorized: jest.fn(async () => options.found ?? null),
    deleteAuthorized: jest.fn(async () => options.found !== null && options.found !== undefined),
    markEnded: jest.fn(async () => undefined),
  };
  const clientQuota = {
    reserve: jest.fn(async () => TICKET),
    settle: jest.fn(async () => undefined),
  };
  const appQuota = {
    reserve: jest.fn(async () => APP_TICKET),
    settle: jest.fn(async () => undefined),
  };
  const service = new SessionsService(
    repository as unknown as SessionRepository,
    clientQuota as unknown as ClientSessionQuotaService,
    appQuota as unknown as AppSessionQuotaService,
  );
  return { service, repository, clientQuota, appQuota };
}

describe('SessionsService', () => {
  describe('create', () => {
    it('stores only the token hash and returns the token once', async () => {
      const { service, repository, clientQuota, appQuota } = build();

      const created = await service.create({ scenario: 'restaurant', level: 'B1' }, CLIENT);

      expect(created.sessionId).toBe(SESSION_ID);
      expect(created.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(repository.create).toHaveBeenCalledWith({
        tokenHash: hashSessionToken(created.token),
        scenario: 'restaurant',
        level: 'B1',
      });
      expect(JSON.stringify(repository.create.mock.calls)).not.toContain(created.token);
      expect(clientQuota.reserve).toHaveBeenCalledWith(CLIENT);
      expect(clientQuota.settle).toHaveBeenCalledWith(TICKET, true);
      expect(appQuota.settle).toHaveBeenCalledWith(APP_TICKET, true);
    });

    it('gives the client allowance back and creates nothing when the app budget is spent', async () => {
      const { service, repository, clientQuota, appQuota } = build();
      const exhausted = new Error('app budget spent');
      appQuota.reserve.mockRejectedValueOnce(exhausted);

      await expect(service.create({ scenario: 'restaurant', level: 'B1' }, CLIENT)).rejects.toBe(
        exhausted,
      );

      expect(repository.create).not.toHaveBeenCalled();
      expect(clientQuota.settle).toHaveBeenCalledTimes(1);
      expect(clientQuota.settle).toHaveBeenCalledWith(TICKET, false);
      expect(appQuota.settle).not.toHaveBeenCalled();
    });

    it('does not touch the app budget when the client allowance is spent', async () => {
      const { service, clientQuota, appQuota } = build();
      clientQuota.reserve.mockRejectedValueOnce(new Error('429'));

      await expect(
        service.create({ scenario: 'restaurant', level: 'B1' }, CLIENT),
      ).rejects.toThrow();

      expect(appQuota.reserve).not.toHaveBeenCalled();
    });

    it('does not create anything when the client allowance is spent', async () => {
      const { service, repository, clientQuota } = build();
      const limit = new Error('429');
      clientQuota.reserve.mockRejectedValueOnce(limit);

      await expect(service.create({ scenario: 'restaurant', level: 'B1' }, CLIENT)).rejects.toBe(
        limit,
      );

      expect(repository.create).not.toHaveBeenCalled();
      expect(clientQuota.settle).not.toHaveBeenCalled();
    });

    it('gives the allowance back when the session could not be stored', async () => {
      const { service, clientQuota, appQuota } = build({ createFails: true });

      await expect(service.create({ scenario: 'restaurant', level: 'B1' }, CLIENT)).rejects.toThrow(
        'db down',
      );

      expect(clientQuota.settle).toHaveBeenCalledWith(TICKET, false);
      expect(appQuota.settle).toHaveBeenCalledWith(APP_TICKET, false);
    });
  });

  describe('authorize', () => {
    it('looks the session up by id and the hash of the token, in one query', async () => {
      const found = record();
      const { service, repository } = build({ found });

      await expect(service.authorize(SESSION_ID, 'token')).resolves.toBe(found);

      expect(repository.findAuthorized).toHaveBeenCalledTimes(1);
      expect(repository.findAuthorized).toHaveBeenCalledWith(SESSION_ID, hashSessionToken('token'));
    });

    it('answers the same 404 SESSION_NOT_FOUND whatever the reason', async () => {
      const { service } = build({ found: null });

      const error = await service.authorize(SESSION_ID, 'wrong').catch((e: unknown) => e);

      expect(error).toMatchObject({ status: 404, code: 'SESSION_NOT_FOUND' });
      expect((error as Error).message).toBe('Session not found');
    });
  });

  describe('authorizeForTurn', () => {
    it('accepts an open session with room', async () => {
      const { service } = build({ found: record({ turnCount: 19 }) });

      await expect(service.authorizeForTurn(SESSION_ID, 't')).resolves.toMatchObject({
        id: SESSION_ID,
      });
    });

    it('answers 409 SESSION_CLOSED for a finished session', async () => {
      const { service } = build({ found: record({ endedAt: new Date() }) });

      await expect(service.authorizeForTurn(SESSION_ID, 't')).rejects.toMatchObject({
        status: 409,
        code: 'SESSION_CLOSED',
      });
    });

    it('answers 409 SESSION_FULL at 20 turns', async () => {
      const { service } = build({ found: record({ turnCount: 20 }) });

      await expect(service.authorizeForTurn(SESSION_ID, 't')).rejects.toMatchObject({
        status: 409,
        code: 'SESSION_FULL',
      });
    });

    it('keeps the 404 for a wrong token (never reveals closed or full)', async () => {
      const { service } = build({ found: null });

      await expect(service.authorizeForTurn(SESSION_ID, 't')).rejects.toMatchObject({
        status: 404,
      });
    });
  });

  describe('authorizeOptionalTurn', () => {
    const TOKEN = 'A'.repeat(43);
    const invalid = { status: 400, code: 'INVALID_SESSION_CREDENTIALS' };

    it('authorizes the turn when id and token are both present', async () => {
      const { service, repository } = build({ found: record() });

      await expect(service.authorizeOptionalTurn(SESSION_ID, TOKEN)).resolves.toMatchObject({
        id: SESSION_ID,
      });
      expect(repository.findAuthorized).toHaveBeenCalledWith(SESSION_ID, hashSessionToken(TOKEN));
    });

    it('keeps the 404 and 409 of authorizeForTurn for a pair that does not authorize', async () => {
      const missing = build({ found: null });
      const full = build({ found: record({ turnCount: 20 }) });

      await expect(missing.service.authorizeOptionalTurn(SESSION_ID, TOKEN)).rejects.toMatchObject({
        status: 404,
      });
      await expect(full.service.authorizeOptionalTurn(SESSION_ID, TOKEN)).rejects.toMatchObject({
        status: 409,
        code: 'SESSION_FULL',
      });
    });

    it('returns null without touching the repository when both are absent', async () => {
      const { service, repository } = build();

      await expect(service.authorizeOptionalTurn(undefined, undefined)).resolves.toBeNull();
      await expect(service.authorizeOptionalTurn(null, undefined)).resolves.toBeNull();
      expect(repository.findAuthorized).not.toHaveBeenCalled();
    });

    it('answers 400 INVALID_SESSION_CREDENTIALS when only one of the two is present', async () => {
      const { service, repository } = build({ found: record() });

      await expect(service.authorizeOptionalTurn(SESSION_ID, undefined)).rejects.toMatchObject(
        invalid,
      );
      await expect(service.authorizeOptionalTurn(undefined, TOKEN)).rejects.toMatchObject(invalid);
      expect(repository.findAuthorized).not.toHaveBeenCalled();
    });

    it.each([
      ['empty', ''],
      ['bad characters', 'bad token!'],
      ['too long', 'A'.repeat(129)],
      ['repeated header', [TOKEN, TOKEN]],
    ])('answers 400 INVALID_SESSION_CREDENTIALS for a %s token', async (_name, token) => {
      const { service, repository } = build({ found: record() });

      await expect(service.authorizeOptionalTurn(SESSION_ID, token)).rejects.toMatchObject(invalid);
      expect(repository.findAuthorized).not.toHaveBeenCalled();
    });
  });

  describe('delete and close', () => {
    it('deletes with the token hash and answers 404 when nothing matched', async () => {
      const ok = build({ found: record() });
      await expect(ok.service.delete(SESSION_ID, 'token')).resolves.toBeUndefined();
      expect(ok.repository.deleteAuthorized).toHaveBeenCalledWith(
        SESSION_ID,
        hashSessionToken('token'),
      );

      const missing = build({ found: null });
      await expect(missing.service.delete(SESSION_ID, 'token')).rejects.toMatchObject({
        status: 404,
        code: 'SESSION_NOT_FOUND',
      });
    });

    it('marks the session as ended', async () => {
      const { service, repository } = build();

      await service.close(SESSION_ID);

      expect(repository.markEnded).toHaveBeenCalledWith(SESSION_ID, expect.any(Date));
    });
  });
});

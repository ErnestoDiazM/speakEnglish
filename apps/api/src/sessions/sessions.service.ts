import { MAX_SESSION_TURNS, type Level, type Scenario } from '@speak/shared';
import { Injectable } from '@nestjs/common';
import { AppSessionQuotaService } from '../quota/app-session-quota.service';
import { ClientSessionQuotaService } from '../quota/client-session-quota.service';
import type { QuotaTicket } from '../quota/quota.domain';
import {
  invalidSessionCredentials,
  sessionClosed,
  sessionFull,
  sessionNotFound,
} from './session.errors';
import { isValidSessionToken } from './sessions.constants';
import { SessionRepository } from './session.repository';
import { generateSessionToken, hashSessionToken } from './session-token';
import type { CreatedSession, SessionRecord } from './session.types';

@Injectable()
export class SessionsService {
  constructor(
    private readonly repository: SessionRepository,
    private readonly clientQuota: ClientSessionQuotaService,
    private readonly appQuota: AppSessionQuotaService,
  ) {}

  /**
   * Creates a session and returns its id with the token, the only time the token exists in clear.
   * Reserves 1 of the client's daily sessions first (429 CLIENT_DAILY_LIMIT when spent), then 1 of
   * the app's (429 QUOTA_EXHAUSTED; the client's unit is given back). Both go back if the session
   * could not be stored.
   */
  async create(
    input: { scenario: Scenario; level: Level },
    clientKey: string,
  ): Promise<CreatedSession> {
    const clientTicket = await this.clientQuota.reserve(clientKey);
    const appTicket = await this.reserveAppSession(clientTicket);
    let created = false;
    try {
      const token = generateSessionToken();
      const sessionId = await this.repository.create({
        tokenHash: hashSessionToken(token),
        ...input,
      });
      created = true;
      return { sessionId, token };
    } finally {
      await this.clientQuota.settle(clientTicket, created);
      await this.appQuota.settle(appTicket, created);
    }
  }

  /** If the app's budget is spent (or its store fails), the client's reservation is released. */
  private async reserveAppSession(clientTicket: QuotaTicket): Promise<QuotaTicket> {
    try {
      return await this.appQuota.reserve();
    } catch (error) {
      await this.clientQuota.settle(clientTicket, false);
      throw error;
    }
  }

  /** 404 SESSION_NOT_FOUND for an unknown id and for a wrong token alike. */
  async authorize(sessionId: string, token: string): Promise<SessionRecord> {
    const session = await this.repository.findAuthorized(sessionId, hashSessionToken(token));
    if (!session) {
      throw sessionNotFound();
    }
    return session;
  }

  /** Authorizes and checks the session can take one more turn: 409 SESSION_CLOSED / SESSION_FULL. */
  async authorizeForTurn(sessionId: string, token: string): Promise<SessionRecord> {
    const session = await this.authorize(sessionId, token);
    if (session.endedAt) {
      throw sessionClosed();
    }
    if (session.turnCount >= MAX_SESSION_TURNS) {
      throw sessionFull();
    }
    return session;
  }

  /**
   * Persistence is opt-in: id and token are all-or-nothing. Both present authorizes the turn like
   * authorizeForTurn; both absent returns null (answer without storing); anything else, including a
   * malformed token, is 400 INVALID_SESSION_CREDENTIALS.
   */
  async authorizeOptionalTurn(
    sessionId: string | null | undefined,
    rawToken: string | string[] | undefined,
  ): Promise<SessionRecord | null> {
    const hasId = typeof sessionId === 'string';
    if (!hasId && rawToken === undefined) {
      return null;
    }
    if (!hasId || !isValidSessionToken(rawToken)) {
      throw invalidSessionCredentials();
    }
    return this.authorizeForTurn(sessionId, rawToken);
  }

  /** Marks the session as finished; it accepts no more turns. */
  async close(sessionId: string): Promise<void> {
    await this.repository.markEnded(sessionId, new Date());
  }

  /** Deletes the session and its turns; 404 when the id and token do not match. */
  async delete(sessionId: string, token: string): Promise<void> {
    const deleted = await this.repository.deleteAuthorized(sessionId, hashSessionToken(token));
    if (!deleted) {
      throw sessionNotFound();
    }
  }
}

import {
  CorrectionsSchema,
  LEVELS,
  MAX_SESSION_TURNS,
  SCENARIOS,
  SessionSummarySchema,
  type Corrections,
  type Level,
  type Scenario,
  type SessionSummary,
} from '@speak/shared';
import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type {
  AppendTurnResult,
  NewSession,
  NewTurn,
  SessionRecord,
  TurnRecord,
} from './session.types';

function toScenario(value: string): Scenario {
  const scenario = SCENARIOS.find((candidate) => candidate === value);
  if (!scenario) throw new Error('Stored session has an unknown scenario');
  return scenario;
}

function toLevel(value: string): Level {
  const level = LEVELS.find((candidate) => candidate === value);
  if (!level) throw new Error('Stored session has an unknown level');
  return level;
}

/** A cached value that no longer fits the schema is treated as absent, so it is recomputed. */
function toSummary(value: unknown): SessionSummary | null {
  const parsed = SessionSummarySchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function toCorrections(value: unknown): Corrections | null {
  const parsed = CorrectionsSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** The only place that talks to Prisma about sessions and turns. */
@Injectable()
export class SessionRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create({ tokenHash, scenario, level }: NewSession): Promise<string> {
    const { id } = await this.prisma.session.create({
      data: { tokenHash, scenario, level },
      select: { id: true },
    });
    return id;
  }

  /**
   * One query on `id AND tokenHash`: an unknown id and a wrong token are the same empty result, so
   * callers cannot tell them apart.
   */
  async findAuthorized(id: string, tokenHash: string): Promise<SessionRecord | null> {
    const row = await this.prisma.session.findFirst({
      where: { id, tokenHash },
      select: {
        id: true,
        scenario: true,
        level: true,
        endedAt: true,
        summary: true,
        _count: { select: { turns: true } },
      },
    });
    if (!row) return null;
    return {
      id: row.id,
      scenario: toScenario(row.scenario),
      level: toLevel(row.level),
      endedAt: row.endedAt,
      summary: toSummary(row.summary),
      turnCount: row._count.turns,
    };
  }

  /** Deletes the session (turns cascade) when id and token match; returns whether it did. */
  async deleteAuthorized(id: string, tokenHash: string): Promise<boolean> {
    const { count } = await this.prisma.session.deleteMany({ where: { id, tokenHash } });
    return count > 0;
  }

  /**
   * Stores the next turn (position = last + 1) and bumps `updatedAt`, atomically. The session row
   * is locked first, so appends and `markEnded` run one at a time: under the lock it re-checks that
   * the session still exists, is open and has room, and stores nothing otherwise.
   */
  async appendTurn(
    sessionId: string,
    { userText, corrections }: NewTurn,
  ): Promise<AppendTurnResult> {
    return this.prisma.$transaction(async (tx) => {
      const locked = await this.lockSession(tx, sessionId);
      if (!locked) return 'missing';
      if (locked.endedAt) return 'closed';
      const { _count: count, _max: max } = await tx.turn.aggregate({
        where: { sessionId },
        _count: { _all: true },
        _max: { position: true },
      });
      if (count._all >= MAX_SESSION_TURNS) return 'full';
      await tx.session.update({
        where: { id: sessionId },
        data: {
          updatedAt: new Date(),
          turns: {
            create: {
              position: (max.position ?? 0) + 1,
              userText,
              corrections: corrections ?? Prisma.DbNull,
            },
          },
        },
      });
      return 'saved';
    });
  }

  /** `SELECT ... FOR UPDATE` on the session row; null when it does not exist (any more). */
  private async lockSession(
    tx: Prisma.TransactionClient,
    sessionId: string,
  ): Promise<{ endedAt: Date | null } | null> {
    const rows = await tx.$queryRaw<{ endedAt: Date | null }[]>`
      SELECT "endedAt" FROM sessions WHERE id = ${sessionId}::uuid FOR UPDATE`;
    return rows[0] ?? null;
  }

  async listTurns(sessionId: string): Promise<TurnRecord[]> {
    const rows = await this.prisma.turn.findMany({
      where: { sessionId },
      orderBy: { position: 'asc' },
      select: { position: true, userText: true, corrections: true },
    });
    return rows.map((row) => ({
      position: row.position,
      userText: row.userText,
      corrections: toCorrections(row.corrections),
    }));
  }

  /** Sets `endedAt` once; later calls keep the first value. Takes the same lock as `appendTurn`. */
  async markEnded(id: string, endedAt: Date): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await this.lockSession(tx, id);
      await tx.session.updateMany({ where: { id, endedAt: null }, data: { endedAt } });
    });
  }

  async saveSummary(id: string, summary: SessionSummary): Promise<void> {
    await this.prisma.session.updateMany({ where: { id }, data: { summary } });
  }

  /** Deletes sessions untouched since `before` (turns cascade); returns how many. */
  async deleteStale(before: Date): Promise<number> {
    const { count } = await this.prisma.session.deleteMany({
      where: { updatedAt: { lt: before } },
    });
    return count;
  }
}

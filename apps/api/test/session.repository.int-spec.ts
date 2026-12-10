import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { Corrections, SessionSummary } from '@speak/shared';
import { validateEnv } from '../src/config/env.validation';
import { PrismaModule } from '../src/prisma/prisma.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { SessionRepository } from '../src/sessions/session.repository';

const HASH = 'int-test-hash-'.padEnd(64, 'a');
const OTHER_HASH = 'int-test-hash-'.padEnd(64, 'b');

const CORRECTIONS: Corrections = {
  original: 'I goed',
  corrected: 'I went',
  changes: [{ from: 'goed', to: 'went', explanation: 'Pasado irregular.' }],
  isCorrect: false,
};

const SUMMARY: SessionSummary = {
  source: 'llm',
  turns: 1,
  adjustedTurns: 1,
  achievements: ['Bien.'],
  recurringErrors: [],
  practicePhrases: ['I went.'],
  suggestedLevel: 'B1',
};

describe('SessionRepository (integration, real PostgreSQL)', () => {
  let prisma: PrismaService;
  let repository: SessionRepository;

  const cleanUp = (): Promise<unknown> =>
    prisma.session.deleteMany({ where: { tokenHash: { in: [HASH, OTHER_HASH] } } });

  const create = (tokenHash = HASH): Promise<string> =>
    repository.create({ tokenHash, scenario: 'restaurant', level: 'B1' });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, validate: validateEnv }),
        PrismaModule,
      ],
      providers: [SessionRepository],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
    repository = moduleRef.get(SessionRepository);
  });

  beforeEach(cleanUp);

  afterAll(async () => {
    await cleanUp();
    await prisma.$disconnect();
  });

  it('creates a session with a v4 uuid id and authorizes it only with the right hash', async () => {
    const id = await create();

    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    await expect(repository.findAuthorized(id, HASH)).resolves.toEqual({
      id,
      scenario: 'restaurant',
      level: 'B1',
      endedAt: null,
      summary: null,
      turnCount: 0,
    });
    await expect(repository.findAuthorized(id, OTHER_HASH)).resolves.toBeNull();
    await expect(
      repository.findAuthorized('00000000-0000-4000-8000-000000000000', HASH),
    ).resolves.toBeNull();
  });

  it('appends turns with consecutive positions, bumps updatedAt and counts them', async () => {
    const id = await create();
    const before = await prisma.session.findUniqueOrThrow({ where: { id } });

    await repository.appendTurn(id, { userText: 'I goed', corrections: CORRECTIONS });
    await repository.appendTurn(id, { userText: 'Hello', corrections: null });

    const turns = await repository.listTurns(id);
    expect(turns).toEqual([
      { position: 1, userText: 'I goed', corrections: CORRECTIONS },
      { position: 2, userText: 'Hello', corrections: null },
    ]);
    expect((await repository.findAuthorized(id, HASH))?.turnCount).toBe(2);
    const after = await prisma.session.findUniqueOrThrow({ where: { id } });
    expect(after.updatedAt.getTime()).toBeGreaterThan(before.updatedAt.getTime());
  });

  it('stores every concurrent append with contiguous positions (the lock serializes them)', async () => {
    const id = await create();

    const results = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        repository.appendTurn(id, { userText: `t${i}`, corrections: null }),
      ),
    );

    expect(results).toEqual(Array(5).fill('saved'));
    const turns = await repository.listTurns(id);
    expect(turns.map((turn) => turn.position)).toEqual([1, 2, 3, 4, 5]);
  });

  it('with the session at 19 turns, concurrent appends save exactly one and answer full to the rest', async () => {
    const id = await create();
    for (let i = 0; i < 19; i += 1) {
      await repository.appendTurn(id, { userText: `t${i}`, corrections: null });
    }

    const results = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        repository.appendTurn(id, { userText: `race${i}`, corrections: null }),
      ),
    );

    expect(results.filter((r) => r === 'saved')).toHaveLength(1);
    expect(results.filter((r) => r === 'full')).toHaveLength(5);
    const positions = (await repository.listTurns(id)).map((turn) => turn.position);
    expect(positions).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  });

  it('stores nothing after markEnded and for a session that no longer exists', async () => {
    const id = await create();
    await repository.appendTurn(id, { userText: 'before', corrections: null });
    await repository.markEnded(id, new Date());

    await expect(repository.appendTurn(id, { userText: 'late', corrections: null })).resolves.toBe(
      'closed',
    );
    await expect(
      repository.appendTurn('00000000-0000-4000-8000-000000000000', {
        userText: 'x',
        corrections: null,
      }),
    ).resolves.toBe('missing');
    expect(await repository.listTurns(id)).toHaveLength(1);
  });

  it('markEnded waits for an append in flight, so a closed session never gains a turn', async () => {
    const id = await create();

    const results = await Promise.all([
      repository.appendTurn(id, { userText: 'a', corrections: null }),
      repository.markEnded(id, new Date()),
      repository.appendTurn(id, { userText: 'b', corrections: null }),
    ]);

    const session = await repository.findAuthorized(id, HASH);
    expect(session?.endedAt).not.toBeNull();
    const saved = results.filter((r) => r === 'saved').length;
    expect(session?.turnCount).toBe(saved);
    expect(await repository.listTurns(id)).toHaveLength(saved);
  });

  it('sets endedAt once and keeps the first value', async () => {
    const id = await create();
    const first = new Date('2026-12-10T10:00:00.000Z');

    await repository.markEnded(id, first);
    await repository.markEnded(id, new Date('2026-12-10T11:00:00.000Z'));

    expect((await repository.findAuthorized(id, HASH))?.endedAt).toEqual(first);
  });

  it('caches a summary and reads it back validated; an invalid cached value reads as absent', async () => {
    const id = await create();

    await repository.saveSummary(id, SUMMARY);
    expect((await repository.findAuthorized(id, HASH))?.summary).toEqual(SUMMARY);

    await prisma.session.update({ where: { id }, data: { summary: { nope: true } } });
    expect((await repository.findAuthorized(id, HASH))?.summary).toBeNull();
  });

  it('deletes with the right hash only, and the turns go with it', async () => {
    const id = await create();
    await repository.appendTurn(id, { userText: 'x', corrections: null });

    await expect(repository.deleteAuthorized(id, OTHER_HASH)).resolves.toBe(false);
    await expect(repository.deleteAuthorized(id, HASH)).resolves.toBe(true);
    await expect(repository.deleteAuthorized(id, HASH)).resolves.toBe(false);

    expect(await prisma.turn.count({ where: { sessionId: id } })).toBe(0);
  });

  it('deletes only stale sessions (by updatedAt), turns included, and is idempotent', async () => {
    const stale = await create();
    const fresh = await create(OTHER_HASH);
    await repository.appendTurn(stale, { userText: 'old', corrections: null });
    const oldDate = new Date(Date.now() - 8 * 86_400_000);
    await prisma.$executeRaw`UPDATE sessions SET "updatedAt" = ${oldDate} WHERE id = ${stale}::uuid`;

    const cutoff = new Date(Date.now() - 7 * 86_400_000);
    await expect(repository.deleteStale(cutoff)).resolves.toBeGreaterThanOrEqual(1);
    await expect(repository.deleteStale(cutoff)).resolves.toBe(0);

    expect(await repository.findAuthorized(stale, HASH)).toBeNull();
    expect(await prisma.turn.count({ where: { sessionId: stale } })).toBe(0);
    expect(await repository.findAuthorized(fresh, OTHER_HASH)).not.toBeNull();
  });
});

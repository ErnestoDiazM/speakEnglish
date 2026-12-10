import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import { validateEnv } from '../src/config/env.validation';
import { PrismaModule } from '../src/prisma/prisma.module';
import { PrismaService } from '../src/prisma/prisma.service';
import type { QuotaKey } from '../src/quota/quota.domain';
import { QuotaRepository } from '../src/quota/quota.repository';

const DAY = '2026-01-15';
const KEY: QuotaKey = { provider: 'groq', model: 'int-test-model', metric: 'REQUESTS' };

describe('QuotaRepository (integration, real PostgreSQL)', () => {
  let prisma: PrismaService;
  let repository: QuotaRepository;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, validate: validateEnv }),
        PrismaModule,
      ],
      providers: [QuotaRepository],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
    repository = moduleRef.get(QuotaRepository);
  });

  beforeEach(async () => {
    await prisma.quotaUsage.deleteMany({ where: { model: KEY.model } });
  });

  afterAll(async () => {
    await prisma.quotaUsage.deleteMany({ where: { model: KEY.model } });
    await prisma.$disconnect();
  });

  const reserve = (amount: number, limit: number): Promise<boolean> =>
    repository.tryReserve({ ...KEY, day: DAY, amount, limit });

  it('accepts exactly the limit under 20 concurrent reservations with limit 10', async () => {
    const results = await Promise.all(Array.from({ length: 20 }, () => reserve(1, 10)));

    expect(results.filter(Boolean)).toHaveLength(10);
    expect(await repository.getUsage({ ...KEY, day: DAY })).toEqual({ reserved: 10, consumed: 0 });
  });

  it('rejects an amount larger than the limit even on the first insertion', async () => {
    expect(await reserve(11, 10)).toBe(false);
    expect(await repository.getUsage({ ...KEY, day: DAY })).toEqual({ reserved: 0, consumed: 0 });
  });

  it('counts consumed usage against the limit after settling', async () => {
    expect(await reserve(6, 10)).toBe(true);
    await repository.settle({ ...KEY, day: DAY, reserved: 6, consumed: 8 });

    expect(await repository.getUsage({ ...KEY, day: DAY })).toEqual({ reserved: 0, consumed: 8 });
    expect(await reserve(3, 10)).toBe(false);
    expect(await reserve(2, 10)).toBe(true);
  });

  it('never lets reserved go below zero and keeps days separate', async () => {
    expect(await reserve(2, 10)).toBe(true);
    await repository.settle({ ...KEY, day: DAY, reserved: 5, consumed: 1 });

    expect(await repository.getUsage({ ...KEY, day: DAY })).toEqual({ reserved: 0, consumed: 1 });
    expect(await repository.getUsage({ ...KEY, day: '2026-01-16' })).toEqual({
      reserved: 0,
      consumed: 0,
    });
  });

  it('deletes only the rows of days before the given one', async () => {
    const old = { ...KEY, day: '2020-01-01' };
    expect(await repository.tryReserve({ ...old, amount: 1, limit: 10 })).toBe(true);
    expect(await reserve(1, 10)).toBe(true);

    await repository.deleteBefore('2020-01-02');

    expect(await repository.getUsage(old)).toEqual({ reserved: 0, consumed: 0 });
    expect(await repository.getUsage({ ...KEY, day: DAY })).toEqual({ reserved: 1, consumed: 0 });
  });
});

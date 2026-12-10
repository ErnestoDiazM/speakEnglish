import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { QuotaDay, QuotaKey, QuotaUsageSnapshot } from './quota.domain';

export interface TryReserveParams extends QuotaKey {
  day: QuotaDay;
  amount: number;
  limit: number;
}

export interface SettleParams extends QuotaKey {
  day: QuotaDay;
  reserved: number;
  consumed: number;
}

@Injectable()
export class QuotaRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Atomic in a single statement: the row is created or incremented only if
   * reserved + consumed + amount stays within the limit. Returns whether it was reserved.
   */
  async tryReserve(params: TryReserveParams): Promise<boolean> {
    const { provider, model, metric, day, amount, limit } = params;
    const rows = await this.prisma.$queryRaw<{ id: number }[]>(Prisma.sql`
      INSERT INTO quota_usage (provider, model, metric, day, reserved, consumed, "updatedAt")
      SELECT ${provider}, ${model}, ${metric}, ${day}::date, ${amount}::int, 0,
             now() AT TIME ZONE 'UTC'
      WHERE ${amount}::int <= ${limit}::int
      ON CONFLICT (provider, model, metric, day) DO UPDATE
        SET reserved = quota_usage.reserved + ${amount}::int,
            "updatedAt" = now() AT TIME ZONE 'UTC'
        WHERE quota_usage.reserved + quota_usage.consumed + ${amount}::int <= ${limit}::int
      RETURNING id`);
    return rows.length > 0;
  }

  /** Moves the reserved amount to consumed; reserved never goes below zero. */
  async settle(params: SettleParams): Promise<void> {
    const { provider, model, metric, day, reserved, consumed } = params;
    await this.prisma.$executeRaw(Prisma.sql`
      UPDATE quota_usage
      SET reserved = GREATEST(reserved - ${reserved}::int, 0),
          consumed = consumed + ${consumed}::int,
          "updatedAt" = now() AT TIME ZONE 'UTC'
      WHERE provider = ${provider} AND model = ${model} AND metric = ${metric}
        AND day = ${day}::date`);
  }

  async getUsage(key: QuotaKey & { day: QuotaDay }): Promise<QuotaUsageSnapshot> {
    const { provider, model, metric, day } = key;
    const row = await this.prisma.quotaUsage.findUnique({
      where: { provider_model_metric_day: { provider, model, metric, day: new Date(day) } },
      select: { reserved: true, consumed: true },
    });
    return row ?? { reserved: 0, consumed: 0 };
  }

  /** Deletes the rows of every day before `day` and returns how many there were. */
  async deleteBefore(day: QuotaDay): Promise<number> {
    const { count } = await this.prisma.quotaUsage.deleteMany({
      where: { day: { lt: new Date(day) } },
    });
    return count;
  }
}

import { Injectable } from '@nestjs/common';

export interface HealthSnapshot {
  uptimeSeconds: number;
  checkedAt: Date;
}

@Injectable()
export class HealthService {
  check(): HealthSnapshot {
    return { uptimeSeconds: process.uptime(), checkedAt: new Date() };
  }
}

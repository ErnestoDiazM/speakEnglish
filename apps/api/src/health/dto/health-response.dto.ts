import type { HealthResponse } from '@speak/shared';
import type { HealthSnapshot } from '../health.service';

export class HealthResponseDto implements HealthResponse {
  status = 'ok' as const;
  uptime!: number;
  timestamp!: string;

  static fromSnapshot(snapshot: HealthSnapshot): HealthResponseDto {
    const dto = new HealthResponseDto();
    dto.uptime = Math.round(snapshot.uptimeSeconds);
    dto.timestamp = snapshot.checkedAt.toISOString();
    return dto;
  }
}

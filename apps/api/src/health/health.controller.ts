import { Controller, Get } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { HealthResponseDto } from './dto/health-response.dto';
import { ReadinessResponseDto } from './dto/readiness-response.dto';
import { HealthService } from './health.service';

@Controller('health')
@SkipThrottle()
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  getHealth(): HealthResponseDto {
    return HealthResponseDto.fromSnapshot(this.healthService.check());
  }

  /** Readiness (checks the database and the drain state); the liveness route above never does. */
  @Get('ready')
  async getReadiness(): Promise<ReadinessResponseDto> {
    await this.healthService.assertReady();
    return new ReadinessResponseDto();
  }
}

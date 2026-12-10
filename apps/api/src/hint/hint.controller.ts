import { Body, Controller, HttpCode, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { normalizeClientIp } from '../common/client-tracker';
import { ChatConcurrencyService } from '../conversation/chat-concurrency.service';
import { HintRequestDto } from './dto/hint-request.dto';
import { HintResponseDto } from './dto/hint-response.dto';
import { HintService } from './hint.service';

@Controller('hint')
export class HintController {
  constructor(
    private readonly hints: HintService,
    private readonly concurrency: ChatConcurrencyService,
  ) {}

  /**
   * "Si te trabas". Shares the chat's one-text-operation-per-client slot (checked before the LLM
   * is called) and has its own named `hint` throttler (see AppModule).
   */
  @Post()
  @HttpCode(200)
  async hint(@Body() dto: HintRequestDto, @Req() request: Request): Promise<HintResponseDto> {
    const clientKey = normalizeClientIp(request.ip);
    const release = this.concurrency.acquire(clientKey);
    try {
      const hint = await this.hints.suggest(
        {
          scenario: dto.scenario,
          level: dto.level,
          history: dto.history,
          kind: dto.kind,
          ...(dto.query !== undefined ? { query: dto.query } : {}),
        },
        clientKey,
      );
      return HintResponseDto.fromHint(hint);
    } finally {
      release();
    }
  }
}

import { Body, Controller, Delete, HttpCode, Param, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { normalizeClientIp } from '../common/client-tracker';
import { ChatConcurrencyService } from '../conversation/chat-concurrency.service';
import { CreateSessionRequestDto } from './dto/create-session-request.dto';
import { CreateSessionResponseDto } from './dto/create-session-response.dto';
import { SessionIdParamDto } from './dto/session-id-param.dto';
import { SessionSummaryResponseDto } from './dto/session-summary-response.dto';
import { SessionTokenHeader } from './session-token.decorator';
import { SessionTokenPipe } from './session-token.pipe';
import { SessionsService } from './sessions.service';
import { SummaryService } from './summary/summary.service';

/** Rate limited by the named `sessions` throttler (see AppModule). */
@Controller('sessions')
export class SessionsController {
  constructor(
    private readonly sessions: SessionsService,
    private readonly summaries: SummaryService,
    private readonly concurrency: ChatConcurrencyService,
  ) {}

  @Post()
  async create(
    @Body() dto: CreateSessionRequestDto,
    @Req() request: Request,
  ): Promise<CreateSessionResponseDto> {
    const created = await this.sessions.create(
      { scenario: dto.scenario, level: dto.level },
      normalizeClientIp(request.ip),
    );
    return CreateSessionResponseDto.fromCreated(created);
  }

  /** Shares the chat's one-text-operation-per-client slot (429 TOO_MANY_REQUESTS when busy). */
  @Post(':id/summary')
  @HttpCode(200)
  async summary(
    @Param() { id }: SessionIdParamDto,
    @SessionTokenHeader(SessionTokenPipe) token: string,
    @Req() request: Request,
  ): Promise<SessionSummaryResponseDto> {
    const clientKey = normalizeClientIp(request.ip);
    const release = this.concurrency.acquire(clientKey);
    try {
      const summary = await this.summaries.summarize(id, token, clientKey);
      return SessionSummaryResponseDto.fromSummary(summary);
    } finally {
      release();
    }
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @Param() { id }: SessionIdParamDto,
    @SessionTokenHeader(SessionTokenPipe) token: string,
  ): Promise<void> {
    await this.sessions.delete(id, token);
  }
}

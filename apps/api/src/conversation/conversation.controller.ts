import { Body, Controller, HttpCode, Post, Req, Res } from '@nestjs/common';
import type { TutorStreamEvent } from '@speak/shared';
import type { Request, Response } from 'express';
import { normalizeClientIp } from '../common/client-tracker';
import { ChatConcurrencyService } from './chat-concurrency.service';
import { ConversationService } from './conversation.service';
import { ChatRequestDto } from './dto/chat-request.dto';
import { writeTutorStream } from './sse/tutor-sse.writer';

@Controller('chat')
export class ConversationController {
  constructor(
    private readonly conversation: ConversationService,
    private readonly concurrency: ChatConcurrencyService,
  ) {}

  /**
   * Streams the tutor turn as SSE. `@Res()` (not Nest's `@Sse`, which is GET-only) allows a POST
   * body and lets errors before the first event use the global filter as a normal HTTP error.
   * The stricter per-route limit is the named `chat` throttler (see AppModule); in-flight chats
   * are capped by ChatConcurrencyService, checked before the LLM is called.
   */
  @Post()
  @HttpCode(200)
  async chat(
    @Body() dto: ChatRequestDto,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const clientKey = normalizeClientIp(request.ip);
    const release = this.concurrency.acquire(clientKey);
    try {
      await writeTutorStream(this.replyTo(dto, clientKey), response);
    } finally {
      release();
    }
  }

  private replyTo(
    dto: ChatRequestDto,
    clientKey: string,
  ): AsyncGenerator<TutorStreamEvent, void, void> {
    return this.conversation.reply(
      {
        scenario: dto.scenario,
        level: dto.level,
        history: dto.history,
        userText: dto.userText,
      },
      clientKey,
    );
  }
}

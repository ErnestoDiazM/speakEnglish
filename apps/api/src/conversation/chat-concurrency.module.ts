import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../config/env.validation';
import { CHAT_MAX_CONCURRENT, ChatConcurrencyService } from './chat-concurrency.service';

/**
 * The per-client slot shared by chat, hint and summary. It lives in its own module so SessionsModule
 * can use it without importing ConversationModule (which already imports SessionsModule).
 */
@Module({
  providers: [
    ChatConcurrencyService,
    {
      provide: CHAT_MAX_CONCURRENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvironmentVariables, true>): number =>
        config.get('CHAT_MAX_CONCURRENT', { infer: true }),
    },
  ],
  exports: [ChatConcurrencyService],
})
export class ChatConcurrencyModule {}

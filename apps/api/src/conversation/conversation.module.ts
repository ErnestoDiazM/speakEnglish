import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../config/env.validation';
import { LlmModule } from '../llm/llm.module';
import { CHAT_MAX_CONCURRENT, ChatConcurrencyService } from './chat-concurrency.service';
import { ConversationController } from './conversation.controller';
import { ConversationService } from './conversation.service';

@Module({
  imports: [LlmModule],
  controllers: [ConversationController],
  providers: [
    ConversationService,
    ChatConcurrencyService,
    {
      provide: CHAT_MAX_CONCURRENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvironmentVariables, true>): number =>
        config.get('CHAT_MAX_CONCURRENT', { infer: true }),
    },
  ],
  exports: [ConversationService],
})
export class ConversationModule {}

import { Module } from '@nestjs/common';
import { LlmModule } from '../llm/llm.module';
import { QuotaModule } from '../quota/quota.module';
import { SessionsModule } from '../sessions/sessions.module';
import { ChatConcurrencyModule } from './chat-concurrency.module';
import { ConversationController } from './conversation.controller';
import { ConversationService } from './conversation.service';

@Module({
  imports: [LlmModule, QuotaModule, SessionsModule, ChatConcurrencyModule],
  controllers: [ConversationController],
  providers: [ConversationService],
  exports: [ConversationService, ChatConcurrencyModule],
})
export class ConversationModule {}

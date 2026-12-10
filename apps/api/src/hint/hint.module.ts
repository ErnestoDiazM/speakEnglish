import { Module } from '@nestjs/common';
import { ConversationModule } from '../conversation/conversation.module';
import { LlmModule } from '../llm/llm.module';
import { QuotaModule } from '../quota/quota.module';
import { HintController } from './hint.controller';
import { HintService } from './hint.service';

/** Separate from ConversationModule (different endpoint, prompt and output) but reuses its text helpers and slot limiter. */
@Module({
  imports: [LlmModule, ConversationModule, QuotaModule],
  controllers: [HintController],
  providers: [HintService],
})
export class HintModule {}

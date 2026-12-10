import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { ConversationService } from '../src/conversation/conversation.service';
import { LlmRouterService } from '../src/llm/llm-router.service';
import type { ChatInput } from '../src/llm/llm.types';
import { happyScript, type Script } from './chat-test-utils';
import type { RouterScript } from './hint-test-utils';

export interface FakeLlm {
  /** What the next summary call answers. */
  current: RouterScript;
  /** How many times the router was called. */
  calls: number;
}

export const SUMMARY_JSON = JSON.stringify({
  achievements: ['Hablaste con claridad.'],
  recurringErrors: [
    {
      pattern: 'Past tense',
      explanation: 'Usa el pasado irregular.',
      examples: [{ from: 'goed', to: 'went' }],
    },
  ],
  practicePhrases: ['I went to the restaurant.', 'She ate pasta.', 'We saw a film.'],
  suggestedLevel: 'B1',
});

/**
 * The real app with only the LLM edges faked: ConversationService emits `script` and the router
 * answers `llm`. Database, quota store, sessions, recorder and summary service are real.
 */
export async function createSessionsApp(
  script: { current: Script },
  llm: FakeLlm,
): Promise<NestExpressApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ConversationService)
    .useValue({ reply: () => script.current() })
    .overrideProvider(LlmRouterService)
    .useValue({
      chat: (input: ChatInput) => {
        llm.calls += 1;
        return llm.current(input);
      },
    })
    .compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  return app;
}

export const defaultScript: { current: Script } = { current: happyScript };

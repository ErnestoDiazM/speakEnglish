import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { LlmRouterService } from '../src/llm/llm-router.service';
import type { ChatInput, RoutedChatStream } from '../src/llm/llm.types';

export type RouterScript = (input: ChatInput) => RoutedChatStream;

export const validBody = {
  scenario: 'restaurant',
  level: 'B1',
  kind: 'next-idea',
  history: [
    { role: 'user', text: 'Hello' },
    { role: 'tutor', text: 'Welcome! What would you like to drink?' },
  ],
};

export const howToSayBody = { ...validBody, kind: 'how-to-say', query: 'quiero un cafe' };

/** A router stream that answers `text` in two chunks. */
export function answer(text: string): RouterScript {
  return async function* () {
    const middle = Math.floor(text.length / 2);
    yield text.slice(0, middle);
    yield text.slice(middle);
    return { provider: 'groq', model: 'fake', finishReason: 'stop' } as const;
  };
}

export const validAnswer = answer(
  '{"suggestion":"I would like a coffee, please.","note":"Con would like suenas mas cortes."}',
);

/** Builds the app with the LLM router replaced by a fake: no provider, key or quota store is reached. */
export async function createHintApp(script: {
  current: RouterScript;
}): Promise<NestExpressApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(LlmRouterService)
    .useValue({ chat: (input: ChatInput) => script.current(input) })
    .compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  return app;
}

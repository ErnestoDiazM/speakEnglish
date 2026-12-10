import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import {
  SESSION_TOKEN_HEADER,
  type CreateSessionResponse,
  type Corrections,
  type TutorStreamEvent,
} from '@speak/shared';
import request from 'supertest';
import type { Response } from 'superagent';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { ConversationService } from '../src/conversation/conversation.service';

export type Script = () => AsyncGenerator<TutorStreamEvent, void, void>;

const CORRECTIONS: Corrections = {
  original: 'I goed to the restaurant',
  corrected: 'I went to the restaurant',
  changes: [
    { from: 'goed', to: 'went', explanation: 'Pasado irregular: go se convierte en went.' },
  ],
  isCorrect: false,
};

export const validBody = {
  scenario: 'restaurant',
  level: 'B1',
  userText: 'I goed to the restaurant',
  history: [
    { role: 'user', text: 'Hello' },
    { role: 'tutor', text: 'Welcome!' },
  ],
};

export async function* happyScript(): AsyncGenerator<TutorStreamEvent, void, void> {
  yield { type: 'delta', text: 'Nice, ' };
  yield { type: 'delta', text: 'what did you eat?' };
  yield { type: 'corrections', corrections: CORRECTIONS };
  yield { type: 'done' };
}

export function collectBody(
  res: Response,
  callback: (error: Error | null, body: string) => void,
): void {
  let data = '';
  res.setEncoding('utf8');
  res.on('data', (chunk: string) => (data += chunk));
  res.on('end', () => callback(null, data));
}

export function eventNames(body: string): string[] {
  return [...body.matchAll(/^event: (.+)$/gm)].map((match) => match[1] as string);
}

/** Builds the app with ConversationService replaced by a fake: the real LLM is never reached. */
export async function createChatApp(script: { current: Script }): Promise<NestExpressApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ConversationService)
    .useValue({ reply: () => script.current() })
    .compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  return app;
}

/** Opens a real session (real database and quota store) and returns its id and token. */
export async function startSession(
  app: NestExpressApplication,
  scenario = 'restaurant',
  level = 'B1',
): Promise<CreateSessionResponse> {
  const res = await request(app.getHttpServer())
    .post('/api/sessions')
    .send({ scenario, level })
    .expect(201);
  return res.body as CreateSessionResponse;
}

/** POST /api/chat without session id or token: answered, never stored (ADR 0006). */
export function chatAnonymous(app: NestExpressApplication, body: object = validBody) {
  return request(app.getHttpServer()).post('/api/chat').send(body);
}

/** POST /api/chat as the given session: the id goes in the body and the token in its header. */
export function chatAs(
  app: NestExpressApplication,
  session: CreateSessionResponse,
  body: object = validBody,
) {
  return request(app.getHttpServer())
    .post('/api/chat')
    .set(SESSION_TOKEN_HEADER, session.token)
    .send({ sessionId: session.sessionId, ...body });
}

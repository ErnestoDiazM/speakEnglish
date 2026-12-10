// Env must be set before AppModule is imported: ConfigModule validates it at import time.
process.env.RATE_LIMIT_PER_IP_PER_HOUR = '1000';
process.env.CHAT_RATE_LIMIT_PER_HOUR = '2';

import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  chatAnonymous,
  chatAs,
  collectBody,
  createChatApp,
  happyScript,
  startSession,
} from './chat-test-utils';

describe('POST /api/chat route throttling (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createChatApp({ current: happyScript });
  });

  afterAll(async () => {
    await app.close();
  });

  it('answers 429 once the stricter chat limit is exceeded', async () => {
    const session = await startSession(app);
    const post = () => chatAs(app, session);
    await post().buffer(true).parse(collectBody).expect(200);
    await post().buffer(true).parse(collectBody).expect(200);

    const res = await post().expect(429);

    expect(res.body).toMatchObject({ statusCode: 429, code: 'TOO_MANY_REQUESTS' });
  });
});

describe('POST /api/chat route throttling without a session (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createChatApp({ current: happyScript });
  });

  afterAll(async () => {
    await app.close();
  });

  it('answers 429 once the chat limit is exceeded', async () => {
    const post = () => chatAnonymous(app);
    await post().buffer(true).parse(collectBody).expect(200);
    await post().buffer(true).parse(collectBody).expect(200);

    const res = await post().expect(429);

    expect(res.body).toMatchObject({ statusCode: 429, code: 'TOO_MANY_REQUESTS' });
  });
});

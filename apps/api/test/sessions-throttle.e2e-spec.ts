// Env must be set before AppModule is imported: ConfigModule validates it at import time.
process.env.RATE_LIMIT_PER_IP_PER_HOUR = '1000';
process.env.SESSION_RATE_LIMIT_PER_HOUR = '2';

import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { happyScript } from './chat-test-utils';
import { answer } from './hint-test-utils';
import { createSessionsApp, SUMMARY_JSON } from './sessions-test-utils';

describe('/api/sessions route throttling (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createSessionsApp(
      { current: happyScript },
      { current: answer(SUMMARY_JSON), calls: 0 },
    );
  });

  afterAll(async () => {
    await app.close();
  });

  it('answers 429 once the stricter sessions limit is exceeded', async () => {
    const create = () =>
      request(app.getHttpServer())
        .post('/api/sessions')
        .send({ scenario: 'restaurant', level: 'B1' });
    await create().expect(201);
    await create().expect(201);

    const res = await create().expect(429);

    expect(res.body).toMatchObject({ statusCode: 429, code: 'TOO_MANY_REQUESTS' });
  });
});

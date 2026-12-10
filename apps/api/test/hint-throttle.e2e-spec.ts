// Env must be set before AppModule is imported: ConfigModule validates it at import time.
process.env.RATE_LIMIT_PER_IP_PER_HOUR = '1000';
process.env.HINT_RATE_LIMIT_PER_HOUR = '2';

import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createHintApp, validAnswer, validBody } from './hint-test-utils';

describe('POST /api/hint route throttling (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createHintApp({ current: validAnswer });
  });

  afterAll(async () => {
    await app.close();
  });

  it('answers 429 once the stricter hint limit is exceeded', async () => {
    const post = () => request(app.getHttpServer()).post('/api/hint').send(validBody);
    await post().expect(200);
    await post().expect(200);

    const res = await post().expect(429);

    expect(res.body).toMatchObject({ statusCode: 429, code: 'TOO_MANY_REQUESTS' });
  });
});

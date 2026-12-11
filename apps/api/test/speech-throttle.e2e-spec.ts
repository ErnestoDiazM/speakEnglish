// Env must be set before AppModule is imported: ConfigModule validates it at import time.
process.env.RATE_LIMIT_PER_IP_PER_HOUR = '1000';
process.env.TRANSCRIBE_RATE_LIMIT_PER_HOUR = '2';

import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { audioBytes } from './audio-fixtures';
import { createSpeechApp } from './speech-test-utils';

describe('POST /api/transcribe route throttling (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createSpeechApp({ current: async () => ({ text: 'Hi', durationSeconds: 1 }) });
  });

  afterAll(async () => {
    await app.close();
  });

  it('answers 429 once the stricter transcribe limit is exceeded', async () => {
    const post = () =>
      request(app.getHttpServer())
        .post('/api/transcribe')
        .attach('audio', audioBytes('webm'), { filename: 'a.webm', contentType: 'audio/webm' });
    await post().expect(200);
    await post().expect(200);

    const res = await post().expect(429);

    expect(res.body).toMatchObject({ statusCode: 429, code: 'TOO_MANY_REQUESTS' });
    // Standard header the web app reads (CORS exposes only Retry-After): about an hour left.
    const retryAfter = Number(res.headers['retry-after']);
    expect(retryAfter).toBeGreaterThan(3500);
    expect(retryAfter).toBeLessThanOrEqual(3600);
  });
});

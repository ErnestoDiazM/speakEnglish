import { Controller, Get } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';

// Health is exempt from throttling, so a throwaway throttled route is needed.
@Controller('ping')
class PingController {
  @Get()
  ping(): { ok: boolean } {
    return { ok: true };
  }
}

describe('Cross-cutting behavior (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [PingController],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('answers 400 with the common format and a request id for malformed JSON', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"broken":')
      .expect(400);

    expect(res.headers['x-request-id']).toBeDefined();
    expect(res.body).toEqual({
      statusCode: 400,
      code: 'BAD_REQUEST',
      message: expect.any(String),
      requestId: res.headers['x-request-id'],
    });
  });

  it('answers 429 in the common error format once the throttle limit is exceeded', async () => {
    const server = app.getHttpServer();
    await request(server).get('/api/ping').expect(200);
    await request(server).get('/api/ping').expect(200);

    const res = await request(server).get('/api/ping').expect(429);

    expect(res.body).toEqual({
      statusCode: 429,
      code: 'TOO_MANY_REQUESTS',
      message: expect.any(String),
      requestId: res.headers['x-request-id'],
    });
  });
});

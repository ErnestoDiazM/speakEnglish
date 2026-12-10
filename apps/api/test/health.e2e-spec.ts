import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { DrainService } from '../src/common/drain.service';
import { HealthRepository } from '../src/health/health.repository';

describe('Health (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/health returns status ok', async () => {
    const res = await request(app.getHttpServer()).get('/api/health').expect(200);

    expect(res.body).toEqual({
      status: 'ok',
      uptime: expect.any(Number),
      timestamp: expect.any(String),
    });
    expect(res.headers['x-request-id']).toBeDefined();
  });

  it('GET /api/health/ready returns status ok when the database answers', async () => {
    const res = await request(app.getHttpServer()).get('/api/health/ready').expect(200);

    expect(res.body).toEqual({ status: 'ok' });
  });

  it('GET /api/health/ready answers 503 in the common format when the database fails', async () => {
    const ping = jest
      .spyOn(app.get(HealthRepository), 'ping')
      .mockRejectedValueOnce(new Error('connection refused'));

    const res = await request(app.getHttpServer()).get('/api/health/ready').expect(503);

    expect(res.body).toEqual({
      statusCode: 503,
      code: 'SERVICE_UNAVAILABLE',
      message: 'Service is not ready',
      requestId: res.headers['x-request-id'],
    });
    ping.mockRestore();
  });

  it('GET /api/health/ready answers 503 while draining, but liveness stays 200', async () => {
    const draining = jest.spyOn(app.get(DrainService), 'isDraining', 'get').mockReturnValue(true);

    await request(app.getHttpServer()).get('/api/health/ready').expect(503);
    await request(app.getHttpServer()).get('/api/health').expect(200);
    draining.mockRestore();
  });

  it('returns the common error format for unknown routes', async () => {
    const res = await request(app.getHttpServer()).get('/api/nope').expect(404);

    expect(res.body).toEqual({
      statusCode: 404,
      code: 'NOT_FOUND',
      message: expect.any(String),
      requestId: res.headers['x-request-id'],
    });
  });
});

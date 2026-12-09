import { Controller, Get } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';

@Controller('ping')
class PingController {
  @Get()
  ping(): { ok: boolean } {
    return { ok: true };
  }
}

describe('TRUST_PROXY_HOPS=0 (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    process.env.TRUST_PROXY_HOPS = '0';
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
    delete process.env.TRUST_PROXY_HOPS;
  });

  it('ignores X-Forwarded-For: spoofed IPs share one throttler bucket (limit 2)', async () => {
    const server = app.getHttpServer();

    await request(server).get('/api/ping').set('X-Forwarded-For', '1.1.1.1').expect(200);
    await request(server).get('/api/ping').set('X-Forwarded-For', '2.2.2.2').expect(200);
    await request(server).get('/api/ping').set('X-Forwarded-For', '3.3.3.3').expect(429);
  });
});

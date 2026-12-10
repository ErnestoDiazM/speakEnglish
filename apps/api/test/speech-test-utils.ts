import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { SpeechService } from '../src/speech/speech.service';
import type { AudioUpload, Transcription } from '../src/speech/speech.types';

export type Transcribe = (audio: AudioUpload, clientKey: string) => Promise<Transcription>;

/** Builds the app with SpeechService replaced by a fake: Groq and the quota store are never reached. */
export async function createSpeechApp(transcribe: {
  current: Transcribe;
}): Promise<NestExpressApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(SpeechService)
    .useValue({
      transcribe: (audio: AudioUpload, clientKey: string) => transcribe.current(audio, clientKey),
    })
    .compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  return app;
}

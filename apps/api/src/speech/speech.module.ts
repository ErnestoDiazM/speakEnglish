import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../config/env.validation';
import { SPEECH_TO_TEXT_ENTRY } from '../llm/free-models';
import { LlmModule } from '../llm/llm.module';
import { LLM_BASE_URLS } from '../llm/llm-providers';
import type { QuotaLimits } from '../quota/quota-limits';
import { QuotaModule } from '../quota/quota.module';
import { QUOTA_LIMITS } from '../quota/quota.service';
import { AudioContentLengthGuard } from './audio-content-length.guard';
import { resolveClientHashSecret } from './client-hash-secret';
import { GroqWhisperProvider } from './groq-whisper.provider';
import { validateSpeechModel } from './speech-model';
import { SpeechController } from './speech.controller';
import { CLIENT_HASH_SECRET, SPEECH_TO_TEXT_PROVIDER, SpeechService } from './speech.service';
import type { SpeechToTextProvider } from './speech.types';
import { TranscribeConcurrencyGuard } from './transcribe-concurrency.guard';
import {
  TRANSCRIBE_MAX_CONCURRENT,
  TranscribeConcurrencyService,
} from './transcribe-concurrency.service';

type Config = ConfigService<EnvironmentVariables, true>;

@Module({
  imports: [QuotaModule, LlmModule],
  controllers: [SpeechController],
  providers: [
    SpeechService,
    AudioContentLengthGuard,
    TranscribeConcurrencyGuard,
    TranscribeConcurrencyService,
    {
      provide: TRANSCRIBE_MAX_CONCURRENT,
      inject: [ConfigService],
      useFactory: (config: Config): number =>
        config.get('TRANSCRIBE_MAX_CONCURRENT', { infer: true }),
    },
    {
      provide: CLIENT_HASH_SECRET,
      inject: [ConfigService],
      useFactory: (config: Config): string =>
        resolveClientHashSecret(config.get('CLIENT_HASH_SECRET', { infer: true })),
    },
    {
      // Throwing here aborts the app boot: the model must be free and have its budgets.
      provide: SPEECH_TO_TEXT_PROVIDER,
      inject: [ConfigService, QUOTA_LIMITS],
      useFactory: (config: Config, limits: QuotaLimits): SpeechToTextProvider | null => {
        validateSpeechModel(SPEECH_TO_TEXT_ENTRY, limits);
        const apiKey = config.get('GROQ_API_KEY', { infer: true });
        return apiKey
          ? new GroqWhisperProvider({
              baseURL: LLM_BASE_URLS.groq,
              apiKey,
              timeoutMs: config.get('LLM_TIMEOUT_MS', { infer: true }),
            })
          : null;
      },
    },
  ],
})
export class SpeechModule {}

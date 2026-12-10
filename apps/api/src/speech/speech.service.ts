import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { CLIENT_DAILY_LIMIT_CODE } from '../common/client-daily-limit';
import { CLIENT_HASH_SECRET } from '../common/client-hash-secret';
import { hashClientKey } from '../common/client-tracker';
import { CodedHttpException } from '../common/coded-http.exception';
import { RetryAfterHttpException } from '../common/retry-after-http.exception';
import { ExhaustionRegistry, SHORT_WAIT_SECONDS } from '../llm/exhaustion-registry';
import { SPEECH_TO_TEXT_ENTRY } from '../llm/free-models';
import {
  AllProvidersExhaustedError,
  ProviderRateLimitedError,
  ProviderRejectedInputError,
} from '../llm/llm.errors';
import {
  ANY_MODEL,
  APP_QUOTA_PROVIDER,
  CLIENT_QUOTA_PROVIDER,
  type QuotaProvider,
  type QuotaTicket,
  secondsUntilQuotaReset,
} from '../quota/quota.domain';
import { QuotaService } from '../quota/quota.service';
import { estimateAudioSeconds } from './audio-duration';
import {
  AUDIO_TOO_LONG_CODE,
  MAX_ACCEPTED_AUDIO_SECONDS,
  MAX_AUDIO_SECONDS,
  MAX_BILLED_AUDIO_SECONDS,
  MIN_BILLED_AUDIO_SECONDS,
  NO_SPEECH_DETECTED_CODE,
  UNSUPPORTED_AUDIO_CODE,
} from './speech.constants';
import type {
  AudioUpload,
  ProviderTranscription,
  SpeechToTextProvider,
  Transcription,
} from './speech.types';

export const SPEECH_TO_TEXT_PROVIDER = Symbol('SPEECH_TO_TEXT_PROVIDER');

interface Reservation {
  client: QuotaTicket;
  app: QuotaTicket;
  requests: QuotaTicket;
  audioSeconds: QuotaTicket;
}

/**
 * Transcribes one audio clip. Reserves quota (client daily audio, app cap, provider requests, audio
 * seconds) before calling the provider and settles it afterwards; any refusal releases what was
 * already reserved. A spent provider budget ends in AllProvidersExhaustedError (the client answers
 * with its browser recognizer); a spent client budget in 429 CLIENT_DAILY_LIMIT.
 */
@Injectable()
export class SpeechService {
  private readonly logger = new Logger(SpeechService.name);
  private readonly entry = SPEECH_TO_TEXT_ENTRY;

  constructor(
    private readonly quota: QuotaService,
    private readonly exhaustion: ExhaustionRegistry,
    /** Null when GROQ_API_KEY is not configured. */
    @Inject(SPEECH_TO_TEXT_PROVIDER) private readonly provider: SpeechToTextProvider | null,
    @Inject(CLIENT_HASH_SECRET) private readonly clientHashSecret: string,
  ) {}

  /** `clientKey` is the normalized client (see normalizeClientIp); only its hash reaches the database. */
  async transcribe(audio: AudioUpload, clientKey: string): Promise<Transcription> {
    const provider = this.provider;
    if (!provider) {
      this.logger.warn('Speech-to-text provider is not configured');
      throw new AllProvidersExhaustedError(SHORT_WAIT_SECONDS);
    }
    this.assertNotTooLong(estimateAudioSeconds(audio));
    const blocked = this.exhaustion.remainingSeconds(this.entry);
    if (blocked > 0) {
      throw new AllProvidersExhaustedError(blocked);
    }
    const reservation = await this.reserve(hashClientKey(clientKey, this.clientHashSecret));

    let result: ProviderTranscription;
    try {
      result = await provider.transcribe({ model: this.entry.model, audio });
    } catch (error) {
      if (error instanceof ProviderRejectedInputError) {
        // The file was refused before any audio was processed: only the request counts.
        await this.settle(reservation, 0);
        throw this.toUnsupported(error);
      }
      // The request may have been processed: keep the request and the whole audio reservation.
      await this.settle(reservation, MAX_AUDIO_SECONDS);
      throw this.toExhausted(error);
    }
    await this.settle(reservation, this.billedSeconds(result.durationSeconds));
    return this.toTranscription(result);
  }

  /** Reserves client audio, app cap, 1 request and the maximum audio; releases all if one is refused. */
  private async reserve(clientHash: string): Promise<Reservation> {
    const { provider, model } = this.entry;
    const held: QuotaTicket[] = [];
    try {
      const client = await this.reserveOne(
        held,
        CLIENT_QUOTA_PROVIDER,
        clientHash,
        'AUDIO_SECONDS',
        MAX_AUDIO_SECONDS,
      );
      const app = await this.reserveOne(held, APP_QUOTA_PROVIDER, ANY_MODEL, 'REQUESTS', 1);
      const requests = await this.reserveOne(held, provider, model, 'REQUESTS', 1);
      const audioSeconds = await this.reserveOne(
        held,
        provider,
        model,
        'AUDIO_SECONDS',
        MAX_AUDIO_SECONDS,
      );
      return { client, app, requests, audioSeconds };
    } catch (error) {
      await Promise.allSettled(held.map((ticket) => this.quota.settle(ticket, 0)));
      throw error;
    }
  }

  private async reserveOne(
    held: QuotaTicket[],
    ...args: Parameters<QuotaService['reserve']>
  ): Promise<QuotaTicket> {
    const ticket = await this.quota.reserve(...args);
    if (!ticket) {
      const [provider] = args;
      this.logger.warn(`No speech-to-text budget left for ${provider}`);
      throw this.refusalFor(provider);
    }
    held.push(ticket);
    return ticket;
  }

  private refusalFor(provider: QuotaProvider): Error {
    const retryAfter = secondsUntilQuotaReset(provider);
    if (provider === CLIENT_QUOTA_PROVIDER) {
      return new RetryAfterHttpException(
        HttpStatus.TOO_MANY_REQUESTS,
        CLIENT_DAILY_LIMIT_CODE,
        'You have used your daily transcription allowance. Please try again tomorrow.',
        retryAfter,
      );
    }
    return new AllProvidersExhaustedError(retryAfter);
  }

  /** Settles every ticket even if one settle fails. The client and Groq audio get the same amount. */
  private async settle(reservation: Reservation, audioSeconds: number): Promise<void> {
    await Promise.allSettled([
      this.quota.settle(reservation.app, 1),
      this.quota.settle(reservation.requests, 1),
      this.quota.settle(reservation.audioSeconds, audioSeconds),
      this.quota.settle(reservation.client, audioSeconds),
    ]);
  }

  /**
   * At least MIN_BILLED_AUDIO_SECONDS. A duration above the reservation is billed in full (the
   * provider really consumed it) but never above MAX_BILLED_AUDIO_SECONDS, the longest any
   * accepted file can plausibly last; an unknown duration counts as the whole reservation.
   */
  private billedSeconds(durationSeconds: number | undefined): number {
    if (durationSeconds === undefined) {
      return MAX_AUDIO_SECONDS;
    }
    const seconds = Math.max(Math.ceil(durationSeconds), MIN_BILLED_AUDIO_SECONDS);
    return Math.min(seconds, MAX_BILLED_AUDIO_SECONDS);
  }

  /** Rejects with 422 before any quota is reserved or the provider is called. */
  private assertNotTooLong(durationSeconds: number | undefined): void {
    if (durationSeconds !== undefined && durationSeconds > MAX_ACCEPTED_AUDIO_SECONDS) {
      throw new CodedHttpException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        AUDIO_TOO_LONG_CODE,
        `Audio is longer than ${MAX_AUDIO_SECONDS} seconds.`,
      );
    }
  }

  private toTranscription({ text, durationSeconds }: ProviderTranscription): Transcription {
    this.assertNotTooLong(durationSeconds);
    const trimmed = text.trim();
    if (trimmed === '') {
      throw new CodedHttpException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        NO_SPEECH_DETECTED_CODE,
        'No speech was detected in the audio.',
      );
    }
    return { text: trimmed, durationSeconds: durationSeconds ?? null };
  }

  private toUnsupported(error: ProviderRejectedInputError): CodedHttpException {
    this.logger.warn(`stt rejected the audio status=${error.status}`);
    return new CodedHttpException(
      HttpStatus.UNPROCESSABLE_ENTITY,
      UNSUPPORTED_AUDIO_CODE,
      'The audio could not be processed. Try recording again.',
    );
  }

  /** Any provider failure ends the same way for the client: use the browser recognizer. */
  private toExhausted(error: unknown): AllProvidersExhaustedError {
    if (error instanceof ProviderRateLimitedError) {
      this.exhaustion.markExhausted(this.entry, error.retryAfter);
      this.logger.warn(`stt 429 retryAfter=${error.retryAfter ?? 'none'}`);
      return new AllProvidersExhaustedError(
        this.exhaustion.remainingSeconds(this.entry) || SHORT_WAIT_SECONDS,
      );
    }
    this.logger.warn(`stt failure error=${error instanceof Error ? error.name : 'unknown'}`);
    return new AllProvidersExhaustedError(SHORT_WAIT_SECONDS);
  }
}

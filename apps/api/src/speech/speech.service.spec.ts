import { HttpException } from '@nestjs/common';
import { audioBytes, wavOf } from '../../test/audio-fixtures';
import { hashClientKey } from '../common/client-tracker';
import { RetryAfterHttpException } from '../common/retry-after-http.exception';
import { ExhaustionRegistry } from '../llm/exhaustion-registry';
import {
  AllProvidersExhaustedError,
  ProviderRateLimitedError,
  ProviderRejectedInputError,
  ProviderUnavailableError,
} from '../llm/llm.errors';
import type { QuotaMetric, QuotaTicket } from '../quota/quota.domain';
import type { QuotaService } from '../quota/quota.service';
import { MAX_BILLED_AUDIO_SECONDS } from './speech.constants';
import { SpeechService } from './speech.service';
import type {
  ProviderTranscription,
  ProviderTranscriptionRequest,
  SpeechToTextProvider,
} from './speech.types';

const AUDIO = { buffer: audioBytes('webm'), format: 'webm' as const };
const CLIENT = '203.0.113.7';
const SECRET = 's'.repeat(32);

/** In-memory QuotaService: budgets by "provider:metric", every settle recorded. */
function fakeQuota(budgets: Record<string, number> = {}) {
  const defaults: Record<string, number> = {
    'client:AUDIO_SECONDS': 600,
    'app:REQUESTS': 100,
    'groq:REQUESTS': 100,
    'groq:AUDIO_SECONDS': 1000,
  };
  const limits = { ...defaults, ...budgets };
  const reserved: QuotaTicket[] = [];
  const settled: { ticket: QuotaTicket; consumed: number }[] = [];
  const quota = {
    reserve: jest.fn(
      async (provider: string, model: string, metric: QuotaMetric, amount: number) => {
        if ((limits[`${provider}:${metric}`] ?? 0) < amount) return null;
        const ticket = { provider, model, metric, day: '2026-12-09', amount } as QuotaTicket;
        reserved.push(ticket);
        return ticket;
      },
    ),
    settle: jest.fn(async (ticket: QuotaTicket, consumed: number) => {
      settled.push({ ticket, consumed });
    }),
  } as unknown as QuotaService;
  const consumedOf = (provider: string, metric: QuotaMetric): number | undefined =>
    settled.find(({ ticket }) => ticket.provider === provider && ticket.metric === metric)
      ?.consumed;
  return { quota, reserved, settled, consumedOf };
}

function fakeProvider(outcome: ProviderTranscription | Error) {
  const requests: ProviderTranscriptionRequest[] = [];
  const provider: SpeechToTextProvider = {
    name: 'groq',
    transcribe: jest.fn(async (request: ProviderTranscriptionRequest) => {
      requests.push(request);
      if (outcome instanceof Error) throw outcome;
      return outcome;
    }),
  };
  return { provider, requests };
}

async function failureOf(promise: Promise<unknown>): Promise<unknown> {
  return promise.then(
    () => undefined,
    (error: unknown) => error,
  );
}

describe('SpeechService', () => {
  let exhaustion: ExhaustionRegistry;

  beforeEach(() => {
    exhaustion = new ExhaustionRegistry();
  });

  it('reserves app request, provider request and 30 audio seconds before calling', async () => {
    const { quota, reserved } = fakeQuota();
    const { provider } = fakeProvider({ text: 'Hello', durationSeconds: 3 });
    (provider.transcribe as jest.Mock).mockImplementationOnce(async () => {
      expect(reserved.map(({ provider: p, metric, amount }) => [p, metric, amount])).toEqual([
        ['client', 'AUDIO_SECONDS', 30],
        ['app', 'REQUESTS', 1],
        ['groq', 'REQUESTS', 1],
        ['groq', 'AUDIO_SECONDS', 30],
      ]);
      return { text: 'Hello', durationSeconds: 3 };
    });

    await new SpeechService(quota, exhaustion, provider, SECRET).transcribe(AUDIO, CLIENT);

    expect(provider.transcribe).toHaveBeenCalledTimes(1);
  });

  it('keys the client budget by a hash of the client, never the IP', async () => {
    const { quota, reserved } = fakeQuota();
    const { provider } = fakeProvider({ text: 'Hello', durationSeconds: 3 });

    await new SpeechService(quota, exhaustion, provider, SECRET).transcribe(AUDIO, CLIENT);

    const clientTicket = reserved.find(({ provider: p }) => p === 'client');
    expect(clientTicket?.model).toBe(hashClientKey(CLIENT, SECRET));
    expect(clientTicket?.model).not.toContain('203.0.113.7');
  });

  it('sends the model and audio and returns trimmed text with the duration', async () => {
    const { quota } = fakeQuota();
    const { provider, requests } = fakeProvider({ text: '  Hello there \n', durationSeconds: 3.2 });

    const result = await new SpeechService(quota, exhaustion, provider, SECRET).transcribe(
      AUDIO,
      CLIENT,
    );

    expect(result).toEqual({ text: 'Hello there', durationSeconds: 3.2 });
    expect(requests).toEqual([{ model: 'whisper-large-v3-turbo', audio: AUDIO }]);
  });

  it('bills at least 10 audio seconds for a short clip', async () => {
    const { quota, consumedOf } = fakeQuota();
    const { provider } = fakeProvider({ text: 'Hi', durationSeconds: 2.1 });

    await new SpeechService(quota, exhaustion, provider, SECRET).transcribe(AUDIO, CLIENT);

    expect(consumedOf('groq', 'AUDIO_SECONDS')).toBe(10);
    expect(consumedOf('client', 'AUDIO_SECONDS')).toBe(10);
    expect(consumedOf('groq', 'REQUESTS')).toBe(1);
    expect(consumedOf('app', 'REQUESTS')).toBe(1);
  });

  it('bills the rounded-up duration when it is above the minimum', async () => {
    const { quota, consumedOf } = fakeQuota();
    const { provider } = fakeProvider({ text: 'Hi', durationSeconds: 17.2 });

    await new SpeechService(quota, exhaustion, provider, SECRET).transcribe(AUDIO, CLIENT);

    expect(consumedOf('groq', 'AUDIO_SECONDS')).toBe(18);
  });

  it('consumes everything reserved when the provider reports no duration', async () => {
    const { quota, consumedOf } = fakeQuota();
    const { provider } = fakeProvider({ text: 'Hi' });

    const result = await new SpeechService(quota, exhaustion, provider, SECRET).transcribe(
      AUDIO,
      CLIENT,
    );

    expect(consumedOf('groq', 'AUDIO_SECONDS')).toBe(30);
    expect(result.durationSeconds).toBeNull();
  });

  it.each([
    [30.6, 31],
    [45.2, 46],
  ])(
    'answers 422 AUDIO_TOO_LONG for %s s and bills the real %s s even above the reservation',
    async (durationSeconds, billed) => {
      const { quota, consumedOf } = fakeQuota();
      const { provider } = fakeProvider({ text: 'long', durationSeconds });

      const error = await failureOf(
        new SpeechService(quota, exhaustion, provider, SECRET).transcribe(AUDIO, CLIENT),
      );

      expect(error).toBeInstanceOf(HttpException);
      expect((error as HttpException).getStatus()).toBe(422);
      expect((error as { code: string }).code).toBe('AUDIO_TOO_LONG');
      expect(consumedOf('groq', 'AUDIO_SECONDS')).toBe(billed);
      expect(consumedOf('client', 'AUDIO_SECONDS')).toBe(billed);
      expect(consumedOf('groq', 'REQUESTS')).toBe(1);
      expect(consumedOf('app', 'REQUESTS')).toBe(1);
    },
  );

  it('rejects a WAV longer than 30.5 s before reserving quota or calling the provider', async () => {
    const { quota } = fakeQuota();
    const { provider } = fakeProvider({ text: 'never', durationSeconds: 3 });

    const error = await failureOf(
      new SpeechService(quota, exhaustion, provider, SECRET).transcribe(wavOf(31), CLIENT),
    );

    expect((error as HttpException).getStatus()).toBe(422);
    expect((error as { code: string }).code).toBe('AUDIO_TOO_LONG');
    expect(quota.reserve).not.toHaveBeenCalled();
    expect(provider.transcribe).not.toHaveBeenCalled();
  });

  it('accepts a WAV of exactly 30 s', async () => {
    const { quota } = fakeQuota();
    const { provider } = fakeProvider({ text: 'ok', durationSeconds: 30 });

    await expect(
      new SpeechService(quota, exhaustion, provider, SECRET).transcribe(wavOf(30), CLIENT),
    ).resolves.toMatchObject({ text: 'ok' });
  });

  it('caps what is billed at the longest plausible duration of an accepted file', async () => {
    const { quota, consumedOf } = fakeQuota();
    const { provider } = fakeProvider({ text: 'bogus', durationSeconds: 100_000 });

    await failureOf(
      new SpeechService(quota, exhaustion, provider, SECRET).transcribe(AUDIO, CLIENT),
    );

    expect(consumedOf('groq', 'AUDIO_SECONDS')).toBe(MAX_BILLED_AUDIO_SECONDS);
    expect(consumedOf('client', 'AUDIO_SECONDS')).toBe(MAX_BILLED_AUDIO_SECONDS);
    expect(MAX_BILLED_AUDIO_SECONDS).toBe(205);
  });

  it('accepts 30.5 s exactly', async () => {
    const { quota } = fakeQuota();
    const { provider } = fakeProvider({ text: 'ok', durationSeconds: 30.5 });

    await expect(
      new SpeechService(quota, exhaustion, provider, SECRET).transcribe(AUDIO, CLIENT),
    ).resolves.toMatchObject({ text: 'ok' });
  });

  it.each(['', '   \n'])('answers 422 NO_SPEECH_DETECTED for the text "%s"', async (text) => {
    const { quota, consumedOf } = fakeQuota();
    const { provider } = fakeProvider({ text, durationSeconds: 4 });

    const error = await failureOf(
      new SpeechService(quota, exhaustion, provider, SECRET).transcribe(AUDIO, CLIENT),
    );

    expect((error as HttpException).getStatus()).toBe(422);
    expect((error as { code: string }).code).toBe('NO_SPEECH_DETECTED');
    expect(consumedOf('groq', 'AUDIO_SECONDS')).toBe(10);
    expect(consumedOf('client', 'AUDIO_SECONDS')).toBe(10);
  });

  it.each([
    ['the app cap', { 'app:REQUESTS': 0 }],
    ['the provider requests', { 'groq:REQUESTS': 0 }],
    ['the audio seconds', { 'groq:AUDIO_SECONDS': 29 }],
  ])('does not call the provider and releases reservations when %s is out', async (_, budgets) => {
    const { quota, reserved, settled } = fakeQuota(budgets);
    const { provider } = fakeProvider({ text: 'x', durationSeconds: 1 });

    const error = await failureOf(
      new SpeechService(quota, exhaustion, provider, SECRET).transcribe(AUDIO, CLIENT),
    );

    expect(error).toBeInstanceOf(AllProvidersExhaustedError);
    expect((error as AllProvidersExhaustedError).retryAfter).toBeGreaterThan(0);
    expect(provider.transcribe).not.toHaveBeenCalled();
    expect(settled).toHaveLength(reserved.length);
    expect(settled.every(({ consumed }) => consumed === 0)).toBe(true);
  });

  it('answers 429 CLIENT_DAILY_LIMIT with Retry-After when the client budget is spent', async () => {
    const { quota, reserved, settled } = fakeQuota({ 'client:AUDIO_SECONDS': 29 });
    const { provider } = fakeProvider({ text: 'x', durationSeconds: 1 });

    const error = await failureOf(
      new SpeechService(quota, exhaustion, provider, SECRET).transcribe(AUDIO, CLIENT),
    );

    expect(error).toBeInstanceOf(RetryAfterHttpException);
    expect((error as RetryAfterHttpException).getStatus()).toBe(429);
    expect((error as RetryAfterHttpException).code).toBe('CLIENT_DAILY_LIMIT');
    expect((error as RetryAfterHttpException).retryAfter).toBeGreaterThan(0);
    expect(provider.transcribe).not.toHaveBeenCalled();
    expect(reserved).toHaveLength(0);
    expect(settled).toHaveLength(0);
  });

  it('releases the client reservation when a later budget is refused', async () => {
    const { quota, consumedOf, settled } = fakeQuota({ 'groq:AUDIO_SECONDS': 0 });
    const { provider } = fakeProvider({ text: 'x', durationSeconds: 1 });

    await failureOf(
      new SpeechService(quota, exhaustion, provider, SECRET).transcribe(AUDIO, CLIENT),
    );

    expect(settled.length).toBeGreaterThan(0);
    expect(consumedOf('client', 'AUDIO_SECONDS')).toBe(0);
  });

  it('is exhausted without touching the quota when the provider is marked exhausted', async () => {
    const { quota } = fakeQuota();
    const { provider } = fakeProvider({ text: 'x', durationSeconds: 1 });
    exhaustion.markExhausted({ provider: 'groq', model: 'whisper-large-v3-turbo' }, 30);

    const error = await failureOf(
      new SpeechService(quota, exhaustion, provider, SECRET).transcribe(AUDIO, CLIENT),
    );

    expect(error).toBeInstanceOf(AllProvidersExhaustedError);
    expect(quota.reserve).not.toHaveBeenCalled();
    expect(provider.transcribe).not.toHaveBeenCalled();
  });

  it('is exhausted when no provider is configured', async () => {
    const { quota } = fakeQuota();

    await expect(
      new SpeechService(quota, exhaustion, null, SECRET).transcribe(AUDIO, CLIENT),
    ).rejects.toBeInstanceOf(AllProvidersExhaustedError);
    expect(quota.reserve).not.toHaveBeenCalled();
  });

  it('marks the provider exhausted on 429 and keeps the request and audio consumed', async () => {
    const { quota, consumedOf } = fakeQuota();
    const { provider } = fakeProvider(new ProviderRateLimitedError('groq', 20));
    const service = new SpeechService(quota, exhaustion, provider, SECRET);

    const error = await failureOf(service.transcribe(AUDIO, CLIENT));

    expect(error).toBeInstanceOf(AllProvidersExhaustedError);
    expect((error as AllProvidersExhaustedError).retryAfter).toBe(20);
    expect(consumedOf('groq', 'REQUESTS')).toBe(1);
    expect(consumedOf('app', 'REQUESTS')).toBe(1);
    expect(consumedOf('groq', 'AUDIO_SECONDS')).toBe(30);
    expect(consumedOf('client', 'AUDIO_SECONDS')).toBe(30);
    // The mark blocks the next attempt before any quota is reserved.
    quota.reserve = jest.fn();
    await expect(service.transcribe(AUDIO, CLIENT)).rejects.toBeInstanceOf(
      AllProvidersExhaustedError,
    );
    expect(quota.reserve).not.toHaveBeenCalled();
  });

  it('turns other provider failures into exhausted with a short wait', async () => {
    const { quota, consumedOf } = fakeQuota();
    const { provider } = fakeProvider(new ProviderUnavailableError('groq', 'HTTP 503'));

    const error = await failureOf(
      new SpeechService(quota, exhaustion, provider, SECRET).transcribe(AUDIO, CLIENT),
    );

    expect(error).toBeInstanceOf(AllProvidersExhaustedError);
    expect((error as AllProvidersExhaustedError).retryAfter).toBe(60);
    expect(consumedOf('groq', 'REQUESTS')).toBe(1);
    expect(consumedOf('app', 'REQUESTS')).toBe(1);
    expect(consumedOf('groq', 'AUDIO_SECONDS')).toBe(30);
    expect(consumedOf('client', 'AUDIO_SECONDS')).toBe(30);
  });

  it('answers 422 UNSUPPORTED_AUDIO when the provider rejects the file and bills no audio', async () => {
    const { quota, consumedOf } = fakeQuota();
    const { provider } = fakeProvider(new ProviderRejectedInputError('groq', 400));

    const error = await failureOf(
      new SpeechService(quota, exhaustion, provider, SECRET).transcribe(AUDIO, CLIENT),
    );

    expect(error).not.toBeInstanceOf(AllProvidersExhaustedError);
    expect((error as HttpException).getStatus()).toBe(422);
    expect((error as { code: string }).code).toBe('UNSUPPORTED_AUDIO');
    expect(consumedOf('groq', 'AUDIO_SECONDS')).toBe(0);
    expect(consumedOf('client', 'AUDIO_SECONDS')).toBe(0);
    expect(consumedOf('groq', 'REQUESTS')).toBe(1);
    expect(consumedOf('app', 'REQUESTS')).toBe(1);
    expect(exhaustion.remainingSeconds({ provider: 'groq', model: 'whisper-large-v3-turbo' })).toBe(
      0,
    );
  });

  it('settles every ticket even when one settle fails', async () => {
    const { quota, consumedOf } = fakeQuota();
    const realSettle = quota.settle as jest.Mock;
    (quota.settle as jest.Mock).mockImplementationOnce(async () => {
      throw new Error('store down');
    });
    const { provider } = fakeProvider({ text: 'Hi', durationSeconds: 12 });

    await new SpeechService(quota, exhaustion, provider, SECRET).transcribe(AUDIO, CLIENT);

    expect(realSettle).toHaveBeenCalledTimes(4);
    expect(consumedOf('groq', 'AUDIO_SECONDS')).toBe(12);
    expect(consumedOf('client', 'AUDIO_SECONDS')).toBe(12);
  });
});

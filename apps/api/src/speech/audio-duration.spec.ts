import { audioBytes, wavOf } from '../../test/audio-fixtures';
import { estimateAudioSeconds } from './audio-duration';

describe('estimateAudioSeconds', () => {
  it('computes the exact duration of a WAV from its byte rate', () => {
    expect(estimateAudioSeconds(wavOf(4))).toBe(4);
    expect(estimateAudioSeconds(wavOf(2, 16_000))).toBe(2);
  });

  it('returns undefined for a WAV without a usable fmt chunk or byte rate', () => {
    expect(estimateAudioSeconds({ buffer: audioBytes('wav'), format: 'wav' })).toBeUndefined();
    expect(estimateAudioSeconds(wavOf(1, 0))).toBeUndefined();
  });

  it.each(['webm', 'ogg', 'mp4', 'mpeg'] as const)(
    'does not guess the duration of compressed %s audio',
    (format) => {
      expect(estimateAudioSeconds({ buffer: audioBytes(format), format })).toBeUndefined();
    },
  );
});

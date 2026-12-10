import { describe, expect, it } from 'vitest';
import { nextSpeed, pickVoice, speechRate, takeSentences } from './tts';

describe('takeSentences', () => {
  it('devuelve las oraciones completas y deja el resto', () => {
    expect(takeSentences("Nice to meet you! I'm Jamie. What do you")).toEqual({
      sentences: ['Nice to meet you!', "I'm Jamie."],
      rest: 'What do you',
    });
  });

  it('no corta sin espacio tras el signo (decimales) ni al final del buffer', () => {
    expect(takeSentences('It costs 3.5 dollars.')).toEqual({
      sentences: [],
      rest: 'It costs 3.5 dollars.',
    });
  });

  it('sin texto, nada', () => {
    expect(takeSentences('')).toEqual({ sentences: [], rest: '' });
  });

  it('el marcado no se interpreta: solo se parte el texto', () => {
    expect(takeSentences('<b>Hi.</b> Next one. ')).toEqual({
      sentences: ['<b>Hi.</b> Next one.'],
      rest: '',
    });
  });
});

describe('velocidad', () => {
  it('multiplica la base del nivel por la pill y cicla 1.0 -> 1.2 -> 0.8', () => {
    expect(speechRate('A2', 1)).toBe(0.85);
    expect(speechRate('B1', 1.2)).toBe(1.14);
    expect(speechRate('C1', 0.8)).toBe(0.84);
    expect(nextSpeed(1)).toBe(1.2);
    expect(nextSpeed(1.2)).toBe(0.8);
    expect(nextSpeed(0.8)).toBe(1);
  });
});

describe('pickVoice', () => {
  const voice = (lang: string) => ({ lang }) as SpeechSynthesisVoice;
  it('prefiere en-US y cae a cualquier ingles', () => {
    expect(pickVoice([voice('es-CL'), voice('en-GB'), voice('en-US')])?.lang).toBe('en-US');
    expect(pickVoice([voice('es-CL'), voice('en_GB')])?.lang).toBe('en_GB');
    expect(pickVoice([voice('es-CL')])).toBeUndefined();
  });
});

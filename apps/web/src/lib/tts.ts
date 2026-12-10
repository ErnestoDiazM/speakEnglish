import type { Level } from '@speak/shared';
import { LEVEL_INFO } from './scenarios';

/** Multiplicador de velocidad sobre la base del nivel; el ciclo empieza en 1.0x. */
const SPEED_STEPS = [
  { value: 1, label: '1.0× normal' },
  { value: 1.2, label: '1.2× rápida' },
  { value: 0.8, label: '0.8× lenta' },
] as const;

export type SpeedValue = (typeof SPEED_STEPS)[number]['value'];

export function nextSpeed(current: SpeedValue): SpeedValue {
  const index = SPEED_STEPS.findIndex((step) => step.value === current);
  return SPEED_STEPS[(index + 1) % SPEED_STEPS.length]!.value;
}

export const speedLabel = (value: SpeedValue): string =>
  SPEED_STEPS.find((step) => step.value === value)?.label ?? SPEED_STEPS[0].label;

export function speechRate(level: Level, speed: number): number {
  return Math.round(LEVEL_INFO[level].speechRate * speed * 100) / 100;
}

/** Primera voz en ingles, prefiriendo en-US. */
export function pickVoice(
  voices: readonly SpeechSynthesisVoice[],
): SpeechSynthesisVoice | undefined {
  const english = voices.filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith('en'));
  return english.find((v) => v.lang.toLowerCase().replace('_', '-') === 'en-us') ?? english[0];
}

/**
 * Separa las oraciones completas de un buffer en streaming (terminadas en . ? ! seguido de
 * espacio). Lo que queda sin terminar se devuelve en `rest`. Texto plano: jamas SSML ni HTML.
 */
export function takeSentences(buffer: string): { sentences: string[]; rest: string } {
  const sentences: string[] = [];
  const boundary = /[.!?…]+["'”’)\]]*\s+/g;
  let start = 0;
  for (let match = boundary.exec(buffer); match; match = boundary.exec(buffer)) {
    const end = match.index + match[0].length;
    const sentence = buffer.slice(start, end).trim();
    if (sentence) sentences.push(sentence);
    start = end;
  }
  return { sentences, rest: buffer.slice(start) };
}

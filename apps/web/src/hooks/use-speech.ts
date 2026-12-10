import type { Level } from '@speak/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  nextSpeed,
  pickVoice,
  speechRate,
  speedLabel,
  takeSentences,
  type SpeedValue,
} from '@/lib/tts';
import { hasSpeechSynthesis, useBrowserSupport } from './use-browser-support';
import { useStoredPreference } from './use-stored-preference';

const isMuted = (value: string): value is 'on' | 'off' => value === 'on' || value === 'off';
const isSpeed = (value: string): value is `${SpeedValue}` => ['0.8', '1', '1.2'].includes(value);

/**
 * Voz del tutor con speechSynthesis. Todo se pasa como TEXTO PLANO (nunca SSML ni HTML).
 * `feed` encola oraciones a medida que llegan del stream; `say` lee un texto explicito (Repetir,
 * OIR) aunque la voz este silenciada, porque es una accion directa del alumno.
 */
export function useSpeech(level: Level) {
  const supported = useBrowserSupport(hasSpeechSynthesis);
  const [voiceState, setVoiceState] = useStoredPreference<'on' | 'off'>(
    'arIA:voice',
    'on',
    isMuted,
  );
  const [speedState, setSpeedState] = useStoredPreference('arIA:speed', '1', isSpeed);
  const muted = voiceState === 'off';
  const speed = Number(speedState) as SpeedValue;

  const [speaking, setSpeaking] = useState(false);
  const pending = useRef(0);
  const buffer = useRef('');
  const settings = useRef({ level, speed, muted });
  useEffect(() => {
    settings.current = { level, speed, muted };
  });

  const enqueue = useCallback((text: string) => {
    if (!text.trim() || !hasSpeechSynthesis()) return;
    const utterance = new SpeechSynthesisUtterance(text);
    const voice = pickVoice(window.speechSynthesis.getVoices());
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang ?? 'en-US';
    utterance.rate = speechRate(settings.current.level, settings.current.speed);
    const finish = () => {
      pending.current = Math.max(0, pending.current - 1);
      if (pending.current === 0) setSpeaking(false);
    };
    utterance.onend = finish;
    utterance.onerror = finish;
    pending.current += 1;
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  }, []);

  const cancel = useCallback(() => {
    buffer.current = '';
    pending.current = 0;
    setSpeaking(false);
    if (hasSpeechSynthesis()) window.speechSynthesis.cancel();
  }, []);

  const feed = useCallback(
    (delta: string) => {
      if (settings.current.muted) return;
      const { sentences, rest } = takeSentences(buffer.current + delta);
      buffer.current = rest;
      sentences.forEach(enqueue);
    },
    [enqueue],
  );

  const flush = useCallback(() => {
    const rest = buffer.current;
    buffer.current = '';
    if (!settings.current.muted) enqueue(rest);
  }, [enqueue]);

  const say = useCallback(
    (text: string) => {
      cancel();
      enqueue(text);
    },
    [cancel, enqueue],
  );

  /** En movil el primer `speak` debe nacer de un gesto: se llama dentro del toque de Enviar. */
  const unlock = useCallback(() => {
    if (hasSpeechSynthesis()) window.speechSynthesis.speak(new SpeechSynthesisUtterance(''));
  }, []);

  const toggleMuted = useCallback(() => {
    if (!muted) cancel();
    setVoiceState(muted ? 'on' : 'off');
  }, [cancel, muted, setVoiceState]);

  const cycleSpeed = useCallback(
    () => setSpeedState(`${nextSpeed(speed)}` as `${SpeedValue}`),
    [setSpeedState, speed],
  );

  useEffect(() => cancel, [cancel]);

  return {
    supported,
    muted,
    speaking,
    speedLabel: speedLabel(speed),
    feed,
    flush,
    say,
    cancel,
    unlock,
    toggleMuted,
    cycleSpeed,
  };
}

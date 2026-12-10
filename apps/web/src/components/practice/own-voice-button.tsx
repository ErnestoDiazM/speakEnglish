'use client';

import { useEffect, useRef, useState } from 'react';
import type { LocalAudio } from '@/lib/audio-store';
import { formatClock } from '@/lib/format';
import { EarIcon, StopIcon } from '../icons';
import { btnPill } from '../ui';

interface OwnVoiceButtonProps {
  audio: LocalAudio;
  /** Se llama antes de reproducir (corta la voz del tutor). */
  onBeforePlay: () => void;
}

/** "0:08 · OIR TU VOZ": reproduce el blob local del turno. Nunca se reenvia ni se guarda. */
export function OwnVoiceButton({ audio, onBeforePlay }: OwnVoiceButtonProps) {
  const [playing, setPlaying] = useState(false);
  const player = useRef<HTMLAudioElement | null>(null);

  useEffect(
    () => () => {
      player.current?.pause();
      player.current = null;
    },
    [],
  );

  function toggle() {
    if (playing) {
      player.current?.pause();
      setPlaying(false);
      return;
    }
    onBeforePlay();
    player.current?.pause();
    const element = new Audio(audio.url);
    player.current = element;
    element.addEventListener('ended', () => setPlaying(false));
    element.addEventListener('error', () => setPlaying(false));
    element.play().then(
      () => setPlaying(true),
      () => setPlaying(false),
    );
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={playing}
      aria-label={playing ? 'Detener tu voz' : `Oír tu voz, ${formatClock(audio.seconds)}`}
      className={btnPill}
    >
      {playing ? <StopIcon className="size-5" /> : <EarIcon className="size-5" />}
      <span className="numeric text-[0.8125rem]">{formatClock(audio.seconds)}</span>
      <span className="type-label text-on-surface">Oír tu voz</span>
    </button>
  );
}

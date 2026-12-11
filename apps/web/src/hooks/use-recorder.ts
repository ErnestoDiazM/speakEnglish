import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AUDIO_BITS_PER_SECOND,
  MAX_RECORD_SECONDS,
  isSilent,
  pickMimeType,
  rms,
} from '@/lib/recorder';
import { hasMediaRecorder, useBrowserSupport } from './use-browser-support';

type RecorderFailure = 'denied' | 'unavailable' | 'silent';

export interface Recording {
  blob: Blob;
  seconds: number;
}

interface Options {
  onComplete: (recording: Recording) => void;
  onFailure: (failure: RecorderFailure) => void;
}

const LEVEL_SAMPLE_MS = 100;

/**
 * Mide el volumen del microfono mientras se graba (AudioContext + AnalyserNode, todo local) y
 * devuelve una funcion que entrega el pico y libera el contexto. Devuelve `null` (no se sabe: se
 * envia igual) si no hay Web Audio, si falla o si el contexto nunca estuvo en marcha: un contexto
 * `suspended` (Safari fuera de un gesto, interrupciones en iOS) entrega ceros y pareceria silencio.
 */
function watchLevel(stream: MediaStream): () => number | null {
  const AudioContextCtor = typeof window === 'undefined' ? undefined : window.AudioContext;
  if (!AudioContextCtor) return () => null;
  let context: AudioContext | undefined;
  try {
    context = new AudioContextCtor();
    if (context.state !== 'running') void context.resume().catch(() => undefined);
    const analyser = context.createAnalyser();
    analyser.fftSize = 2048;
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    const audio = context;
    let peak: number | null = null;
    const sample = () => {
      if (audio.state !== 'running') return;
      analyser.getFloatTimeDomainData(samples);
      peak = Math.max(peak ?? 0, rms(samples));
    };
    const interval = setInterval(sample, LEVEL_SAMPLE_MS);
    return () => {
      clearInterval(interval);
      sample();
      void audio.close().catch(() => undefined);
      return peak;
    };
  } catch {
    void context?.close().catch(() => undefined);
    return () => null;
  }
}

/**
 * Grabacion con MediaRecorder: pide el microfono solo al llamar a `start`, corta sola a 30 s y
 * libera las pistas (`track.stop()`) al terminar. `cancel` descarta lo grabado. Si la grabacion
 * quedo en silencio (p. ej. microfono silenciado), no se envia: Whisper inventaria una frase.
 */
export function useRecorder(options: Options) {
  const supported = useBrowserSupport(hasMediaRecorder);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const discard = useRef(false);
  const starting = useRef(false);
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  const clearTimer = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  }, []);

  const stop = useCallback(() => {
    if (recorder.current?.state === 'recording') recorder.current.stop();
  }, []);

  const cancel = useCallback(() => {
    discard.current = true;
    stop();
  }, [stop]);

  const start = useCallback(async () => {
    if (recorder.current || starting.current) return;
    starting.current = true;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (error) {
      starting.current = false;
      const name = error instanceof DOMException ? error.name : '';
      latest.current.onFailure(
        name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'unavailable',
      );
      return;
    }
    starting.current = false;

    let media: MediaRecorder;
    const mimeType = pickMimeType((type) => MediaRecorder.isTypeSupported(type));
    try {
      media = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        audioBitsPerSecond: AUDIO_BITS_PER_SECOND,
      });
    } catch {
      stream.getTracks().forEach((track) => track.stop());
      latest.current.onFailure('unavailable');
      return;
    }

    const chunks: Blob[] = [];
    const startedAt = Date.now();
    const stopLevel = watchLevel(stream);
    discard.current = false;
    media.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    media.onerror = () => {
      discard.current = true;
      if (media.state === 'recording') media.stop();
      else stopLevel();
      latest.current.onFailure('unavailable');
    };
    media.onstop = () => {
      const peak = stopLevel();
      stream.getTracks().forEach((track) => track.stop());
      clearTimer();
      recorder.current = null;
      setRecording(false);
      setElapsed(0);
      if (discard.current || chunks.length === 0) return;
      if (isSilent(peak)) {
        latest.current.onFailure('silent');
        return;
      }
      const seconds = Math.min((Date.now() - startedAt) / 1000, MAX_RECORD_SECONDS);
      latest.current.onComplete({
        blob: new Blob(chunks, { type: media.mimeType || mimeType || 'audio/webm' }),
        seconds,
      });
    };

    recorder.current = media;
    media.start();
    setRecording(true);
    setElapsed(0);
    timer.current = setInterval(() => {
      const seconds = Math.floor((Date.now() - startedAt) / 1000);
      setElapsed(seconds);
      if (seconds >= MAX_RECORD_SECONDS) stop();
    }, 250);
  }, [clearTimer, stop]);

  useEffect(
    () => () => {
      discard.current = true;
      clearTimer();
      if (recorder.current?.state === 'recording') recorder.current.stop();
    },
    [clearTimer],
  );

  return { supported, recording, elapsed, start, stop, cancel };
}

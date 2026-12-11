import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, describeError, isAbortError, micError, type UiError } from '@/lib/api/errors';
import { transcribeAudio } from '@/lib/api/transcribe';
import type { InputSource } from '@/lib/exchange';
import { useDictation } from './use-dictation';
import { useRecorder, type Recording } from './use-recorder';

export interface VoiceResult {
  text: string;
  source: InputSource;
  /** Grabacion propia, solo para "Oir tu voz"; null al dictar con el navegador. */
  recording: Recording | null;
}

export type VoiceStatus = 'idle' | 'recording' | 'processing' | 'listening';
export type VoiceBackend = 'server' | 'dictation' | 'none';

interface Options {
  onResult: (result: VoiceResult) => void;
  onNotice: (notice: UiError) => void;
  /** Se llama justo antes de empezar a capturar (p. ej. cancelar la voz del tutor). */
  onBeforeStart?: () => void;
}

/**
 * Entrada por voz con el orden de la especificacion: MediaRecorder + /api/transcribe; si
 * transcribe da 429 o no hay MediaRecorder, dictado del navegador; si tampoco, solo teclado.
 */
export function useVoiceInput({ onResult, onNotice, onBeforeStart }: Options) {
  const [processing, setProcessing] = useState(false);
  const [preferDictation, setPreferDictation] = useState(false);
  const controller = useRef<AbortController | null>(null);

  const dictation = useDictation({
    onFinish: (text) => {
      if (text) onResult({ text, source: 'dictated', recording: null });
    },
    onFailure: (reason) =>
      onNotice(micError(reason === 'denied' ? 'mic-denied' : 'mic-unavailable')),
  });

  const handleRecorded = useCallback(
    async (recording: Recording) => {
      const abort = new AbortController();
      controller.current = abort;
      setProcessing(true);
      try {
        const { text } = await transcribeAudio(recording.blob, abort.signal);
        onResult({ text, source: 'transcribed', recording });
      } catch (error) {
        if (isAbortError(error)) return;
        if (error instanceof ApiError && error.status === 429 && dictation.supported) {
          // Cuota o limite de transcripcion: se pasa al dictado del navegador y el alumno repite.
          setPreferDictation(true);
          onNotice({
            kind: 'quota',
            tone: 'status',
            action: 'dismiss',
            retryAfterSeconds: null,
            message:
              'La transcripción del servidor no está disponible ahora. Usaremos el dictado del navegador (puede enviar el audio a su proveedor). Toca para hablar otra vez.',
          });
        } else {
          onNotice(describeError(error, 'transcribe'));
        }
      } finally {
        if (controller.current === abort) controller.current = null;
        setProcessing(false);
      }
    },
    [dictation.supported, onNotice, onResult],
  );

  const recorder = useRecorder({
    onComplete: (recording) => void handleRecorded(recording),
    onFailure: (failure) => {
      if (failure === 'silent') {
        onNotice(micError('mic-silent'));
        return;
      }
      if (dictation.supported && failure === 'unavailable') {
        setPreferDictation(true);
        return;
      }
      onNotice(micError(failure === 'denied' ? 'mic-denied' : 'mic-unavailable'));
    },
  });

  const backend: VoiceBackend =
    recorder.supported && !preferDictation ? 'server' : dictation.supported ? 'dictation' : 'none';

  const status: VoiceStatus = recorder.recording
    ? 'recording'
    : processing
      ? 'processing'
      : dictation.listening
        ? 'listening'
        : 'idle';

  /** Un toque empieza; otro toque termina. */
  const toggle = useCallback(() => {
    if (recorder.recording) return recorder.stop();
    if (dictation.listening) return dictation.stop();
    if (processing || backend === 'none') return;
    onBeforeStart?.();
    if (backend === 'server') void recorder.start();
    else dictation.start();
  }, [backend, dictation, onBeforeStart, processing, recorder]);

  const stop = useCallback(() => {
    recorder.stop();
    dictation.stop();
  }, [dictation, recorder]);

  useEffect(() => () => controller.current?.abort(), []);

  return {
    backend,
    status,
    elapsed: recorder.elapsed,
    interim: dictation.interim,
    toggle,
    stop,
  };
}

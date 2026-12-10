import { useCallback, useEffect, useRef, useState } from 'react';
import { useBrowserSupport } from './use-browser-support';

/** Tipos minimos de la Web Speech API (no vienen en lib.dom de forma fiable). */
interface RecognitionResult {
  readonly isFinal: boolean;
  readonly 0: { readonly transcript: string };
}
interface RecognitionEvent {
  readonly resultIndex: number;
  readonly results: { readonly length: number; readonly [index: number]: RecognitionResult };
}
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type RecognitionConstructor = new () => Recognition;

function getConstructor(): RecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

interface Options {
  /** Texto final del dictado (vacio si no se entendio nada). */
  onFinish: (text: string) => void;
  onFailure: (reason: 'denied' | 'unavailable') => void;
}

/**
 * Dictado del navegador (SpeechRecognition) como respaldo cuando /api/transcribe da 429 o no hay
 * MediaRecorder. `interim` es el texto parcial; todo se trata como texto plano.
 */
export function useDictation(options: Options) {
  const supported = useBrowserSupport(() => getConstructor() !== null);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const recognition = useRef<Recognition | null>(null);
  const transcript = useRef('');
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  const start = useCallback(() => {
    const Ctor = getConstructor();
    if (!Ctor || recognition.current) return;
    const instance = new Ctor();
    instance.lang = 'en-US';
    instance.interimResults = true;
    instance.continuous = false;
    transcript.current = '';

    instance.onresult = (event) => {
      let finalText = '';
      let partial = '';
      for (let i = 0; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (!result) continue;
        if (result.isFinal) finalText += result[0].transcript;
        else partial += result[0].transcript;
      }
      transcript.current = finalText;
      setInterim((finalText + partial).trim());
    };
    instance.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        latest.current.onFailure('denied');
      } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
        latest.current.onFailure('unavailable');
      }
    };
    instance.onend = () => {
      recognition.current = null;
      setListening(false);
      setInterim('');
      latest.current.onFinish(transcript.current.trim() || '');
    };

    recognition.current = instance;
    setListening(true);
    try {
      instance.start();
    } catch {
      recognition.current = null;
      setListening(false);
      latest.current.onFailure('unavailable');
    }
  }, []);

  const stop = useCallback(() => recognition.current?.stop(), []);

  useEffect(
    () => () => {
      if (recognition.current) {
        recognition.current.onend = null;
        recognition.current.abort();
      }
    },
    [],
  );

  return { supported, listening, interim, start, stop };
}

'use client';

import { MAX_USER_TEXT_CHARS } from '@speak/shared';
import { useEffect, useId, useRef, type KeyboardEvent } from 'react';
import type { VoiceBackend, VoiceStatus } from '@/hooks/use-voice-input';
import { formatClock } from '@/lib/format';
import { TEXT_COUNTER_FROM } from '@/lib/limits';
import { MAX_RECORD_SECONDS } from '@/lib/recorder';
import { KeyboardIcon, MicIcon, SendIcon } from '../icons';
import { btnPill, btnPrimary, column, shell } from '../ui';
import { RecordButton } from './record-button';
import { Waveform } from './waveform';

interface DockProps {
  mode: 'voice' | 'text';
  onModeChange: (mode: 'voice' | 'text') => void;
  voice: {
    backend: VoiceBackend;
    status: VoiceStatus;
    elapsed: number;
    interim: string;
    onToggle: () => void;
  };
  voiceDisabledReason: string | null;
  text: string;
  onTextChange: (text: string) => void;
  onSend: () => void;
  sendDisabledReason: string | null;
  /** True cuando el texto viene de una transcripcion aun sin enviar. */
  transcriptionPending: boolean;
  /** Ayuda bajo el campo (p. ej. "Puedes corregir el texto antes de enviarlo"). */
  helper: string | null;
  /** Cada cambio de este numero lleva el foco al campo de texto. */
  focusToken: number;
  usingBrowserDictation: boolean;
}

export function Dock(props: DockProps) {
  const { mode, voice, text, helper, focusToken } = props;
  const field = useRef<HTMLTextAreaElement>(null);
  const reasonId = useId();
  const helperId = useId();

  // Foco en el campo cuando el padre lo pide (tras transcribir, error de microfono, "Escribir").
  useEffect(() => {
    if (focusToken > 0) field.current?.focus();
  }, [focusToken, mode]);

  // Auto-alto de 1 a 4 lineas.
  useEffect(() => {
    const element = field.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${element.scrollHeight}px`;
  }, [text, mode]);

  const voiceAvailable = voice.backend !== 'none';
  const showText = mode === 'text' || !voiceAvailable;
  const sendBlocked = Boolean(props.sendDisabledReason) || !text.trim();

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      if (!sendBlocked) props.onSend();
    }
  }

  const remaining = MAX_RECORD_SECONDS - voice.elapsed;
  const capturing = voice.status === 'recording' || voice.status === 'listening';

  return (
    <div className="bg-background pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className={shell}>
        <div
          className={`${column} rounded-dock border border-outline-variant bg-surface-container-lowest p-3`}
        >
          {showText ? (
            <div className="flex flex-col gap-2">
              <label htmlFor="mensaje" className="sr-only">
                Tu mensaje en inglés
              </label>
              <div className="rounded-row border border-outline bg-surface-container-lowest px-4 py-2 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-on-surface">
                <textarea
                  id="mensaje"
                  ref={field}
                  lang="en"
                  rows={1}
                  maxLength={MAX_USER_TEXT_CHARS}
                  enterKeyHint="send"
                  placeholder="Escribe en inglés…"
                  value={text}
                  onChange={(event) => props.onTextChange(event.target.value)}
                  onKeyDown={onKeyDown}
                  aria-describedby={`${helperId} ${reasonId}`}
                  className="block max-h-[7.5rem] w-full resize-none bg-transparent text-body outline-none placeholder:text-on-surface-variant"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {voiceAvailable ? (
                  <button
                    type="button"
                    onClick={() => props.onModeChange('voice')}
                    className={btnPill}
                  >
                    <MicIcon className="size-5" />
                    {props.transcriptionPending ? 'Volver a grabar' : 'Hablar'}
                  </button>
                ) : null}
                <p
                  id={helperId}
                  className={`min-w-0 flex-1 basis-40 text-[0.8125rem] text-on-surface-variant ${
                    helper === null && text.length < TEXT_COUNTER_FROM ? 'max-sm:sr-only' : ''
                  }`}
                >
                  {helper ?? 'Ctrl o Cmd + Enter para enviar.'}
                  {text.length >= TEXT_COUNTER_FROM ? (
                    <span className="numeric ml-2">
                      {text.length}/{MAX_USER_TEXT_CHARS}
                    </span>
                  ) : null}
                </p>
                <button
                  type="button"
                  onClick={() => !sendBlocked && props.onSend()}
                  aria-disabled={sendBlocked}
                  className={btnPrimary}
                >
                  <SendIcon className="size-5" />
                  Enviar
                </button>
              </div>
              <span id={reasonId} className="sr-only">
                {props.sendDisabledReason ?? ''}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-4">
              <RecordButton
                status={voice.status}
                disabledReason={props.voiceDisabledReason}
                reasonId={reasonId}
                onClick={voice.onToggle}
              />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="text-title font-semibold">
                  {voice.status === 'recording' && 'Grabando tu voz'}
                  {voice.status === 'listening' && 'Escuchando…'}
                  {voice.status === 'processing' && 'Transcribiendo…'}
                  {voice.status === 'idle' && 'Toca para hablar'}
                </p>
                {voice.status === 'recording' ? (
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className={`numeric text-[0.875rem] ${remaining <= 5 ? 'font-medium underline' : 'text-on-surface-variant'}`}
                    >
                      {formatClock(voice.elapsed)} / {formatClock(MAX_RECORD_SECONDS)}
                    </span>
                    <Waveform active />
                  </div>
                ) : voice.status === 'listening' ? (
                  <p lang="en" className="line-clamp-2 text-[0.9375rem] text-on-surface-variant">
                    {voice.interim || '…'}
                  </p>
                ) : (
                  <p id={reasonId} className="text-[0.8125rem] text-on-surface-variant">
                    {props.voiceDisabledReason ??
                      (props.usingBrowserDictation
                        ? 'Dictado del navegador: puede enviar el audio a su proveedor (p. ej. Google en Chrome).'
                        : 'Toca para grabar. Hasta 30 segundos.')}
                  </p>
                )}
                {capturing && props.usingBrowserDictation ? (
                  <p className="text-[0.8125rem] text-on-surface-variant">
                    Dictado del navegador: puede enviar el audio a su proveedor (p. ej. Google en
                    Chrome)
                  </p>
                ) : null}
              </div>
              <button type="button" onClick={() => props.onModeChange('text')} className={btnPill}>
                <KeyboardIcon className="size-5" />
                Escribir
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

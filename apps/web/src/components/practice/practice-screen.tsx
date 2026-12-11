'use client';

import { MAX_USER_TEXT_CHARS, type Level, type Scenario } from '@speak/shared';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useClock, useCountdown } from '@/hooks/use-clock';
import { useHints } from '@/hooks/use-hints';
import { useSpeech } from '@/hooks/use-speech';
import { useTutorChat } from '@/hooks/use-tutor-chat';
import { useVoiceInput, type VoiceResult } from '@/hooks/use-voice-input';
import { streamChat, type SessionCredentials, type TutorStreamer } from '@/lib/api/chat';
import { rateLimitMessage, type ErrorAction, type UiError } from '@/lib/api/errors';
import { createSession, deleteSession } from '@/lib/api/sessions';
import { AudioStore } from '@/lib/audio-store';
import { createDemoStreamer, DEMO_LABEL, DEMO_LABEL_SHORT, demoSteps } from '@/lib/demo-script';
import { isPending, type InputSource } from '@/lib/exchange';
import { afterSeconds, formatWait } from '@/lib/format';
import { SUGGESTED_TURNS } from '@/lib/limits';
import { SCENARIO_INFO, homeHref } from '@/lib/scenarios';
import { createSessionStreamer } from '@/lib/session-streamer';
import { localSummary } from '@/lib/summary';
import { Banner } from '../banner';
import { btnOutline, column, shell } from '../ui';
import { ContextRow } from './context-row';
import { Conversation } from './conversation';
import { Dock } from './dock';
import { HintPanel } from './hint-panel';
import { PracticeHeader } from './practice-header';
import { SessionSummary } from './session-summary';
import { Transcript } from './transcript';

const ACTION_LABEL: Record<ErrorAction, string> = {
  retry: 'Reintentar',
  demo: 'Probar modo demo',
  write: 'Escribir mi mensaje',
  record: 'Grabar de nuevo',
  dismiss: 'Entendido',
  finish: 'Terminar charla',
};

interface PracticeScreenProps {
  scenario: Scenario;
  level: Level;
  /** El alumno activo guardar sus frases (solo vale con consentimiento). Fijo en toda la pantalla. */
  saveText: boolean;
  /** Hay consentimiento vigente para enviar voz y texto a los proveedores de IA. */
  hasConsent: boolean;
  /** Arranca en la charla de ejemplo (la URL trae `modo=demo`). */
  startInDemo: boolean;
}

export function PracticeScreen({
  scenario,
  level,
  saveText,
  hasConsent,
  startInDemo,
}: PracticeScreenProps) {
  const router = useRouter();
  const info = SCENARIO_INFO[scenario];
  const demoScript = demoSteps(scenario);

  const [view, setView] = useState<'chat' | 'summary'>('chat');
  // Sesion de la API: perezosa, solo en memoria; el modo demo nunca la crea.
  const [live] = useState(() =>
    createSessionStreamer(
      {
        create: (request, signal) => createSession(request, signal),
        stream: streamChat,
        remove: (session) => deleteSession(session),
      },
      { persist: saveText },
    ),
  );
  const viewRef = useRef(view);
  useEffect(() => {
    viewRef.current = view;
  }, [view]);
  // Al salir de la pantalla (p. ej. cambio de situacion) se borra la sesion viva, salvo la del resumen.
  useEffect(
    () => () => {
      if (viewRef.current !== 'summary') live.discard({ deleteRemote: true });
    },
    [live],
  );
  const [summarySession, setSummarySession] = useState<SessionCredentials | null>(null);
  const [demoStreamer, setDemoStreamer] = useState<TutorStreamer | null>(() =>
    startInDemo ? createDemoStreamer() : null,
  );
  const demo = demoStreamer !== null;

  const [mode, setMode] = useState<'voice' | 'text'>(startInDemo ? 'text' : 'voice');
  const [draft, setDraft] = useState(startInDemo ? (demoScript[0]?.userLine ?? '') : '');
  const [draftSource, setDraftSource] = useState<InputSource>('typed');
  const [helper, setHelper] = useState<string | null>(null);
  const [focusToken, setFocusToken] = useState(0);

  const [notice, setNotice] = useState<UiError | null>(null);
  const [rateLimitUntil, setRateLimitUntil] = useState<number | null>(null);
  const [quota, setQuota] = useState<{ backAt: number | null } | null>(null);
  const [liveStatus, setLiveStatus] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const [audioStore] = useState(() => new AudioStore());

  const speech = useSpeech(level);
  const rateRemaining = useCountdown(rateLimitUntil);
  const nowMs = useClock(quota?.backAt != null) * 1000;
  const quotaBack = quota?.backAt != null && nowMs >= quota.backAt;
  const quotaBlocked = quota !== null && !demo && !quotaBack;

  const requestFocus = useCallback(() => setFocusToken((token) => token + 1), []);

  const chat = useTutorChat({
    scenario,
    level,
    streamer: demoStreamer ?? live.stream,
    onStart: () => setLiveStatus(`${info.character} está escribiendo`),
    onDelta: speech.feed,
    onCorrections: (corrections) => {
      const count = corrections?.changes.length ?? 0;
      if (count > 0)
        setLiveStatus(`Corrección disponible, ${count} ${count === 1 ? 'ajuste' : 'ajustes'}`);
    },
    onComplete: (text) => {
      speech.flush();
      setAnnouncement(`${info.character}: ${text}`);
      if (demoStreamer) {
        const next = demoScript[chat.exchanges.filter((e) => e.status === 'complete').length + 1];
        if (next) setDraft(next.userLine);
      }
    },
    onFail: (error) => {
      speech.cancel();
      setLiveStatus('');
      setNotice(error);
      if (error.kind === 'rate-limit') {
        setRateLimitUntil(afterSeconds(error.retryAfterSeconds ?? 0));
      } else if (error.kind === 'quota' || error.kind === 'client-limit') {
        setQuota({
          backAt: error.retryAfterSeconds === null ? null : afterSeconds(error.retryAfterSeconds),
        });
      }
    },
  });
  const { exchanges } = chat;

  const completedTurns = exchanges.filter((e) => e.status === 'complete').length;
  const busy = exchanges.some(isPending);

  const handleVoiceResult = useCallback(
    ({ text, source, recording }: VoiceResult) => {
      if (recording) audioStore.stage(recording.blob, recording.seconds);
      else audioStore.discardStaged();
      setDraft(text.slice(0, MAX_USER_TEXT_CHARS));
      setDraftSource(source);
      setMode('text');
      setHelper('Puedes corregir el texto antes de enviarlo.');
      setLiveStatus('Listo, revisa tu texto');
      requestFocus();
    },
    [audioStore, requestFocus],
  );

  const handleVoiceNotice = useCallback(
    (error: UiError) => {
      setNotice(error);
      if (error.kind === 'mic-denied' || error.kind === 'mic-unavailable') {
        setMode('text');
        requestFocus();
      }
    },
    [requestFocus],
  );

  const voice = useVoiceInput({
    onResult: handleVoiceResult,
    onNotice: handleVoiceNotice,
    onBeforeStart: speech.cancel,
  });
  const voiceBusy = voice.status !== 'idle';

  const hints = useHints({ scenario, level, exchanges, demoStep: demo ? completedTurns : null });
  const hintCooldown = useCountdown(hints.cooldownUntil);

  const demoFinished = demo && completedTurns >= demoScript.length;
  const sendBlockedReason = busy
    ? `Espera la respuesta de ${info.character}`
    : quotaBlocked
      ? 'Cuota agotada'
      : rateRemaining > 0
        ? `Espera ${formatWait(rateRemaining)}`
        : demoFinished
          ? 'Fin de la charla de ejemplo'
          : voiceBusy
            ? 'Termina de grabar'
            : null;
  const canRetry = !busy && !quotaBlocked && rateRemaining === 0;

  function resetConversation() {
    const urls = chat.exchanges.flatMap((e) => (e.audio ? [e.audio.url] : []));
    chat.reset();
    // La sesion que se ve en el resumen tiene su propio "Borrar mi sesion": no se toca aqui.
    live.discard({ deleteRemote: view !== 'summary' });
    voice.stop();
    speech.cancel();
    audioStore.revokeAll();
    if (urls.length) chat.dropAudio(urls);
    setDraft('');
    setDraftSource('typed');
    setHelper(null);
    setNotice(null);
    setLiveStatus('');
    setAnnouncement('');
    hints.dismiss();
  }

  function enterDemo() {
    resetConversation();
    setDemoStreamer(() => createDemoStreamer());
    setMode('text');
    setDraft(demoScript[0]?.userLine ?? '');
    setView('chat');
    requestFocus();
  }

  function exitDemo() {
    if (!hasConsent) {
      // Sin consentimiento no hay conversacion real: se vuelve al inicio a pedirlo.
      router.push(homeHref(scenario, level));
      return;
    }
    resetConversation();
    setDemoStreamer(null);
    setQuota(null);
    setMode('voice');
  }

  function send() {
    const text = draft.trim();
    if (!text || sendBlockedReason || busy) return;
    speech.unlock(); // el primer speak en movil debe nacer de este gesto
    const fromVoice = draftSource !== 'typed';
    if (!fromVoice) audioStore.discardStaged();
    const { audio, evicted } = audioStore.commit();
    if (evicted.length) chat.dropAudio(evicted.map((a) => a.url));
    chat.send({ text, source: draftSource, audio });
    hints.dismiss();
    setNotice(null);
    setDraft('');
    setDraftSource('typed');
    setHelper(null);
    if (fromVoice && !demo) setMode('voice');
  }

  function retry(id: string) {
    if (!canRetry) return;
    setNotice(null);
    chat.retry(id);
  }

  function listen(text: string) {
    speech.say(text);
  }

  function useSuggestion(suggestion: string) {
    setDraft((current) =>
      (current.trim() ? `${current.trim()} ${suggestion}` : suggestion).slice(
        0,
        MAX_USER_TEXT_CHARS,
      ),
    );
    setMode('text');
    requestFocus();
  }

  function finish() {
    if (completedTurns === 0) {
      resetConversation();
      router.push('/');
      return;
    }
    chat.abort();
    voice.stop();
    speech.cancel();
    const urls = exchanges.flatMap((e) => (e.audio ? [e.audio.url] : []));
    audioStore.revokeAll();
    chat.dropAudio(urls);
    setSummarySession(demo ? null : live.credentials());
    setView('summary');
  }

  function restart() {
    if (demo) {
      enterDemo();
      return;
    }
    resetConversation();
    setMode('voice');
    setView('chat');
  }

  function runNoticeAction(action: ErrorAction) {
    const failed = exchanges.findLast((e) => e.status === 'failed' || e.status === 'cut');
    setNotice(null);
    if (action === 'demo') enterDemo();
    else if (action === 'finish') finish();
    else if (action === 'retry' && failed) chat.retry(failed.id);
    else if (action === 'write') {
      setMode('text');
      requestFocus();
    } else if (action === 'record') voice.toggle();
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== 'Escape') return;
    voice.stop();
    speech.cancel();
  }

  // Avisa antes de cerrar la pestana si hay turnos en memoria (no hay persistencia en esta fase).
  const hasTurns = completedTurns > 0 && view === 'chat';
  useEffect(() => {
    if (!hasTurns) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hasTurns]);

  const rateNoticeDone = notice?.kind === 'rate-limit' && rateRemaining === 0;
  const visibleNotice = notice && !rateNoticeDone ? notice : null;
  const noticeMessage =
    visibleNotice?.kind === 'rate-limit' ? rateLimitMessage(rateRemaining) : visibleNotice?.message;

  const recordingHint =
    voice.status === 'recording' && voice.elapsed === 20
      ? 'Quedan 10 segundos'
      : voice.status === 'recording' && voice.elapsed === 25
        ? 'Quedan 5 segundos'
        : null;
  const status =
    recordingHint ??
    (voice.status === 'recording'
      ? 'Grabando'
      : voice.status === 'processing'
        ? 'Transcribiendo'
        : liveStatus);

  const hintReason = busy
    ? `Espera la respuesta de ${info.character}`
    : voiceBusy
      ? 'Termina de grabar'
      : quotaBlocked
        ? 'Cuota agotada'
        : null;

  const lastFailed = exchanges.some((e) => e.status === 'failed' || e.status === 'cut');
  const voiceReason = busy
    ? `Espera la respuesta de ${info.character}`
    : quotaBlocked
      ? 'Cuota agotada'
      : rateRemaining > 0
        ? `Espera ${formatWait(rateRemaining)}`
        : lastFailed
          ? 'Reintenta el mensaje que no se envió'
          : null;

  return (
    <div className="flex h-dvh flex-col" onKeyDown={onKeyDown}>
      <PracticeHeader
        level={level}
        demo={demo}
        emphasizeFinish={completedTurns >= SUGGESTED_TURNS}
        onFinish={finish}
      />

      <main className="flex min-h-0 flex-1 flex-col">
        {view === 'chat' ? (
          <h1 className="sr-only">
            {demo ? 'Charla de ejemplo' : 'Charla en vivo'}: {info.label}, con {info.character}
          </h1>
        ) : null}
        {demo ? (
          <div className="border-b border-outline-variant bg-surface-container">
            <div className={`${shell} flex items-center gap-x-4 py-2`}>
              <p className="type-label min-w-0 flex-1 text-on-surface">
                <span className="sm:hidden">{DEMO_LABEL_SHORT}</span>
                <span className="hidden sm:inline">{DEMO_LABEL}</span>
              </p>
              {quota === null || quotaBack ? (
                <button
                  type="button"
                  onClick={exitDemo}
                  className={`${btnOutline} min-h-9 shrink-0 px-4 text-[0.875rem]`}
                >
                  {quotaBack ? (
                    'Pasar a conversación real'
                  ) : (
                    <>
                      <span className="sm:hidden">Probar en vivo</span>
                      <span className="hidden sm:inline">Probar conversación real</span>
                    </>
                  )}
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        <ContextRow info={info} completedTurns={completedTurns} />

        {view === 'summary' ? (
          <SessionSummary
            local={localSummary(exchanges)}
            session={summarySession}
            demo={demo}
            canListen={speech.supported}
            onListen={listen}
            onSessionDeleted={() => live.discard()}
            onRestart={restart}
            onChangeScenario={() => router.push('/')}
          />
        ) : (
          <>
            <Transcript label="Conversación" anchorId={exchanges.at(-1)?.id}>
              <Conversation
                exchanges={exchanges}
                info={info}
                demo={demo}
                canRetry={canRetry}
                onRetry={retry}
                onListen={listen}
                onBeforePlayOwnVoice={speech.cancel}
                onUseStarter={(text) => {
                  setDraft(text);
                  setDraftSource('typed');
                  setMode('text');
                  requestFocus();
                }}
                speech={{
                  supported: speech.supported,
                  muted: speech.muted,
                  speaking: speech.speaking,
                  speedLabel: speech.speedLabel,
                  onRepeat: listen,
                  onToggleMuted: speech.toggleMuted,
                  onCycleSpeed: speech.cycleSpeed,
                }}
              />
            </Transcript>

            <div className={`${shell} flex flex-col gap-3 pb-2`}>
              <div
                className={`${column} -m-1 flex max-h-[38dvh] flex-col gap-3 overflow-y-auto p-1`}
              >
                {visibleNotice && noticeMessage ? (
                  <Banner
                    tone={visibleNotice.tone}
                    action={{
                      label: ACTION_LABEL[visibleNotice.action],
                      onClick: () => runNoticeAction(visibleNotice.action),
                    }}
                  >
                    {noticeMessage}
                  </Banner>
                ) : null}
                {demo && quotaBack ? (
                  <Banner
                    tone="status"
                    action={{ label: 'Pasar a conversación real', onClick: exitDemo }}
                  >
                    La cuota ya volvió.
                  </Banner>
                ) : null}
                {demoFinished ? (
                  <Banner tone="status" action={{ label: 'Terminar charla', onClick: finish }}>
                    Terminó la charla de ejemplo. Mira tu resumen.
                  </Banner>
                ) : null}
                <HintPanel
                  state={hints.state}
                  cooldown={hintCooldown}
                  disabledReason={hintReason}
                  onAsk={(kind, query) => void hints.ask(kind, query)}
                  onUse={useSuggestion}
                  onDismiss={hints.dismiss}
                />
              </div>
            </div>

            <Dock
              mode={demo ? 'text' : mode}
              onModeChange={(next) => {
                setMode(next);
                if (next === 'text') requestFocus();
              }}
              voice={{
                backend: demo ? 'none' : voice.backend,
                status: voice.status,
                elapsed: voice.elapsed,
                interim: voice.interim,
                onToggle: () => {
                  if (voice.status === 'recording') setLiveStatus('Grabación detenida');
                  voice.toggle();
                },
              }}
              voiceDisabledReason={voiceReason}
              text={draft}
              onTextChange={setDraft}
              onSend={send}
              sendDisabledReason={sendBlockedReason}
              transcriptionPending={draftSource !== 'typed' && draft.length > 0}
              helper={
                helper ?? (demo && !demoFinished ? 'Envía la frase de ejemplo o edítala.' : null)
              }
              focusToken={focusToken}
              usingBrowserDictation={voice.backend === 'dictation'}
            />
          </>
        )}
      </main>

      <p role="status" className="sr-only">
        {status}
      </p>
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}

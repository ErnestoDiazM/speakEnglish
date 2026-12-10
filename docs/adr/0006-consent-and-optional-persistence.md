# ADR 0006: Prior consent for AI processing and opt-in text storage

- Status: Accepted
- Date: 2026-12-10
- Amends: ADR 0005 (sections 3, 4, 6, 9). Everything not mentioned here stays as in 0005.

## Context

The public demo sends the learner's voice (for transcription) and text to third-party AI providers in
the United States (Groq, Google AI Studio, OpenRouter), and stores the learner's phrases and their
corrections for 7 days (`SESSION_RETENTION_DAYS`) to build the end-of-session summary. Today both
happen without asking: the web creates a session lazily on the first send and the privacy notice is
only a paragraph on the home page.

The product owner decided to follow the spirit of Chilean personal data law (Ley 19.628 now;
Ley 21.719 coming: free, informed, specific and prior consent, duty to inform, international
transfer rules). This ADR is a technical design, not legal advice; the wording of the policy needs
the owner's review.

Decisions already taken:

1. Practice with the real tutor requires a prior, unchecked-by-default consent to send voice and text
   to AI providers in the US. Without it only the demo (scripted, never calls the API) is available.
2. Storing the learner's text for 7 days becomes OPTIONAL and OFF by default. If it is not enabled,
   no session is created and nothing is persisted; the summary is built in the browser.
3. A `/privacidad` page and corrected texts.

What the code does today (verified):

- `ChatRequestDto.sessionId` is mandatory; the controller authorizes it (`authorizeForTurn`) and wraps
  the stream with `SessionTurnRecorder`. `ConversationService` does not know about sessions.
- Nothing that limits cost depends on the session: the per-IP `chat` and global throttlers, the
  in-flight cap (`ChatConcurrencyService`), the per-client daily text cap
  (`ClientTextQuotaService.reserve(clientKey)` inside `ConversationService.reply`,
  `CLIENT_TEXT_REQUESTS_PER_DAY`) and the provider budgets in `quota-limits.ts` (plus
  `APP_REQUESTS_PER_DAY`) are all keyed by IP or provider.
- The history sent to the model comes from the client (`history` in the body, sanitized by
  `normalizeHistory`); the server never reads it from the database.
- The summary endpoint, the retention job, `MAX_SESSION_TURNS` (20) and the session quotas
  (`SESSIONS_PER_CLIENT_PER_DAY`, `SESSIONS_PER_DAY`) only matter for stored sessions.
- `/api/transcribe` and `/api/hint` do not use sessions.
- The web already handles "no session": in demo mode `SessionSummary` receives `session = null`,
  `useSessionSummary` never calls the API and the local summary (`summarizeCorrections` in
  `@speak/shared`, via `localSummary(exchanges)`) is shown. The demo is only reachable today from an
  error banner (`runNoticeAction('demo')`), so it needs a new entry point.
- The access log has no IP, headers, query or body; the client hash used for quotas is an HMAC.

## Decision

### 1. API: `sessionId` becomes optional

- `ChatRequestDto.sessionId` gets `@IsOptional()` (keeps `@IsUUID('4')`). No new field, no new
  endpoint, no migration.
- The pair (`sessionId`, `X-Session-Token`) is all-or-nothing:
  - both present: authorized and recorded exactly as today (404/409 as today);
  - both absent: the turn is answered and NOT recorded;
  - only one of them: `400` with code `INVALID_SESSION_CREDENTIALS`. Silently ignoring a token or an
    id would hide client bugs and could make a client believe a turn was stored.
- Controller stays thin: it asks `SessionsService.authorizeOptionalTurn(sessionId, rawToken)`, which
  returns a `SessionRecord` or `null`, and wraps the stream with `recorder.record(...)` only when it
  got a session. `SessionTokenPipe` is not used on this route any more (it rejects a missing header);
  the token format check moves into the service method, reusing `SESSION_TOKEN_PATTERN`.
- No change in `ConversationService`, `SessionTurnRecorder`, repositories, Prisma or `shared`.

### 2. Limits do not depend on the session (nothing can be skipped)

Without a session the following still apply, unchanged and before the LLM is called: global
throttler, `chat` throttler (`CHAT_RATE_LIMIT_PER_HOUR`), `ChatConcurrencyService`, per-client text
cap (`CLIENT_TEXT_REQUESTS_PER_DAY`, reserved in `ConversationService.reply`), provider budgets and
`APP_REQUESTS_PER_DAY`, DTO limits (`MAX_USER_TEXT_CHARS`, `MAX_REQUEST_HISTORY_TURNS`).

What is lost, and why it is acceptable:

- `MAX_SESSION_TURNS` (20 per session): it was never a cost control. Without a session the same
  client is bounded by the text cap (120/day) and the chat throttler (20/hour/IP). The old
  worst case (10 sessions x 20 turns = 200/day) was already above the text cap, so the text cap was
  the binding limit.
- `SESSIONS_PER_DAY` (app) no longer gates chats that do not store anything. The global bound on LLM
  usage is the provider budgets plus `APP_REQUESTS_PER_DAY`, which are independent of sessions.
- An e2e test must prove the text cap and the `chat` throttler return 429 without a session.

### 3. Consent evidence: not stored on the server

- Without a session there is nothing to attach it to, and the server cannot verify what the browser
  claims. A `consentedAt`/`policyVersion` column on `Session` would only prove consent for the users
  who also opted into storage, not for the larger group who consented to AI processing only. A
  partial record gives false assurance.
- For stored sessions, the act of creating one (`POST /api/sessions`, `createdAt`) is itself the
  opt-in to storage, and nothing else is stored. No migration, no new field in
  `CreateSessionRequest`.
- The policy text is versioned in git (`/privacidad` page plus `CONSENT_VERSION`), which documents
  what each version said.
- Descartado: `consentVersion` in `CreateSessionRequest` + migration. Revisit if the owner is advised
  that provable server-side consent is required; the cost would be one nullable column, one DTO
  field and a migration.
- The consent gate is a UI gate. The public API remains callable by any HTTP client, protected by the
  same limits as before; this is the same trust model as the rest of the demo and must be stated in
  the privacy page without overpromising.

### 4. Web: where the choices live

- Consent: checkbox (unchecked) in `components/setup-form.tsx`, above the CTA, linking to
  `/privacidad`. The label states what is sent (voice for transcription, text for the reply and
  corrections), to whom (Groq, Google, OpenRouter), where (United States) and that these providers
  may use it to improve their models. The CTA "Empezar a practicar" is disabled (`aria-disabled`
  plus the reason in text, not colour only) until it is checked.
- Persistence of consent: `localStorage` key `speak.consent`, value = `CONSENT_VERSION`
  (`lib/consent.ts`, web only). It is a functional record of a choice, not personal data, and
  remembering it avoids asking in every tab. A changed `CONSENT_VERSION` invalidates it (ask again).
  Unchecking the box on the home page or the withdraw button on `/privacidad` removes the key.
  Reuses `useStoredPreference` (it already guards against blocked storage and SSR).
- Opt-in to storage: second checkbox "Guardar mis frases 7 días para el resumen con IA" (unchecked),
  with one line saying that it can be deleted from the summary. It is chosen at the start and is
  fixed for the whole practice screen; there is no mid-session switch. To change it the user goes
  back (`Cambiar situación`). A mid-session switch would need partial history upload, a second
  consent moment and new states for no real need.
- Persistence of that choice: `sessionStorage` key `speak.save-text` (`'1'`), written when pressing
  the CTA and read by the practice route. Not `localStorage`: the opt-in to storage is re-asked on
  every visit and default-off is preserved. Not a URL parameter: a crafted link must not be able
  to turn storage on. `useStoredPreference` gets an optional `storage: 'local' | 'session'`
  argument.
- Practice route gate: `/practica` renders a small client wrapper (`PracticeGate`) that, after
  hydration, reads consent and the storage choice and then renders `PracticeScreen` with props
  `saveText: boolean`, `hasConsent: boolean` and `startInDemo: boolean`. Without consent and without
  `modo=demo`, it redirects to `/` keeping the situation and level. The wrapper renders nothing until
  hydrated, so the redirect never fires on the server snapshot.
- Demo as the no-consent path: below the CTA, a secondary link "Ver una charla de ejemplo (no envía
  nada)" goes to `/practica?...&modo=demo` (`practiceHref` gets an optional `demo` flag). Demo never
  calls the API (verified: voice backend `none`, scripted streamer, scripted hints). In demo,
  "Probar conversación real" goes to `/` when there is no consent, otherwise it works as today.

### 5. Web: streaming and summary without a session

- `session-streamer.ts`: `createSessionStreamer(deps, { persist })`. With `persist = false` it never
  calls `deps.create`, calls `deps.stream(request, null, signal)` and `credentials()` stays `null`.
  With `persist = true` the behaviour (lazy create, retry once on SESSION_NOT_FOUND) is unchanged.
- `lib/api/chat.ts` `streamChat(request, session | null, ...)`: with `null` it sends neither
  `sessionId` nor the token header.
- `PracticeScreen` passes `{ persist: saveText }`. `finish()` already sets
  `summarySession = demo ? null : live.credentials()`, so without a session the summary is the local
  one and `useSessionSummary` makes no request. `SessionSummary` adds one sentence when `session`
  is `null` and not in demo: "Este es un resumen básico hecho en tu navegador. Para el resumen con
  IA, activa guardar tus frases al empezar." The "Tu sesión guardada" block already only renders
  with a session.
- If the user chose to save and `POST /api/sessions` fails (sessions quota 429), the error is shown
  as today. Falling back to an unsaved chat is a possible improvement, not in this ADR.

### 6. Texts and privacy page

- New `apps/web/src/app/privacidad/page.tsx` (static server component, Spanish): who is responsible
  and a contact (owner to provide), what is processed (voice for transcription, text, corrections;
  IP only transiently for rate limiting and as an HMAC for daily quotas, never next to the text),
  purposes, providers and international transfer to the US with their free-tier training warning,
  what is stored only if opted in (phrases and corrections, 7 days, delete button in the summary),
  what is never stored (audio), browser dictation fallback sending audio to the browser vendor,
  rights (access, rectification, deletion, opposition; how to exercise them) and how to withdraw
  consent, minors (not directed to them), policy version and date.
- Link to `/privacidad` from the header or a footer and from the consent label.
- Fix the home paragraph in `app/page.tsx` ("se guardan 7 días" becomes "solo si lo activas"),
  `session-summary.tsx` copy, README and `docs/deploy-dokploy.md` mentions, and the comment in
  `.env.example` (retention only applies to opted-in sessions). ADR 0005 gets a line pointing to
  this ADR.

### 7. Rollout and compatibility

- API first, web second. The API change is backward compatible (old clients keep sending the id and
  token). A new web against the old API would get 400 on every chat, so the web PRs must not be
  deployed before the API PR.
- Tabs opened before the web deploy keep running the old JS (create session always, no consent) until
  they are reloaded. Their sessions still expire in 7 days and can be deleted from the summary. No
  server kill switch: not worth a new flag for a short window.
- Existing stored sessions need no migration; the retention job keeps deleting them.

## Estimates and PR split (each < 400 lines including tests)

| PR | Scope | Owner | Est. lines |
| --- | --- | --- | --- |
| 1 | API: optional `sessionId`, `authorizeOptionalTurn`, error code, unit + e2e tests (no session, mismatch, limits still apply), `.env.example` comment | backend | 130-170 |
| 2 | Web: `/privacidad`, link, home and summary copy, README/deploy docs | ux-ui then frontend | 200-260 |
| 3 | Web: consent + opt-in checkboxes, `lib/consent.ts`, storage param, gate, demo entry, streamer and `streamChat` with `null`, summary note, tests | frontend | 300-380 |

PR 1 and PR 2 do not share files and can run in parallel; PR 3 goes after both (it links to the
page) and after PR 1 is deployed.

## Alternatives discarded

- Keep `sessionId` mandatory and create an "ephemeral" session in the database that is deleted at
  the end: it still writes the learner's text (even briefly), keeps the quotas coupled to sessions
  and is not what the owner decided.
- Server-side session in memory: loses state on restart and does not scale past one replica; the
  client already holds the history.
- Cookie-based consent: needs a cookie banner and server reads for no benefit; the web calls the API
  cross-origin without credentials.
- Persist the storage opt-in in `localStorage`: easier, but turns a storage opt-in into a silent
  default for later visits.
- Consent as a header or body flag validated by the API: unverifiable, gives a false sense of
  enforcement.
- Mid-session activation of storage: see section 4.

## Consequences

- Positive: no personal text is stored unless the user asks; explicit prior consent before any
  third-party processing; smaller API change than a new endpoint; cost limits are unchanged and
  independent of sessions.
- Negative: the default summary is the basic local one (no LLM summary, no `achievements` block),
  so fewer users see the richer summary. Consent is a UI gate and cannot be proven server-side.
  Old open tabs may store text without consent for up to 7 days.
- Tests to adjust: `apps/api/test/sessions.e2e-spec.ts` (the case "chat without sessionId is
  rejected" becomes "accepted and not recorded"), `sessions.service.spec.ts`, `chat-test-utils.ts`
  (add a `chatAnonymous` helper), `apps/web/src/lib/session-streamer.test.ts`,
  `lib/api/chat.test.ts`, `lib/scenarios.test.ts` (`practiceHref` with `demo`).
- Open questions: legal entity and contact for the policy; whether the owner wants server-side proof
  of consent; whether the demo needs to be the default for visitors who decline; wording reviewed by
  someone qualified before publishing.

# speak-english (arIA)

A voice tutor for practising spoken English. You pick a situation, talk to the character out loud,
and get corrections explained in Spanish. It runs only on free-tier LLMs and never goes over their
daily quota.

**Live demo:** [speak.easysolutions.cl](https://speak.easysolutions.cl), or a
[scripted example chat](https://speak.easysolutions.cl/practica?escenario=small-talk&nivel=B1&modo=demo)
that sends nothing to any provider.

[![CI](https://github.com/ErnestoDiazM/speakEnglish/actions/workflows/ci.yml/badge.svg)](https://github.com/ErnestoDiazM/speakEnglish/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Node 24](https://img.shields.io/badge/node-24-339933)

> **En español:** tutor de conversación en inglés por voz. Eliges una situación (entrevista,
> restaurante, charla casual, reunión técnica) y un nivel (A2, B1, C1), hablas con el personaje y
> ves tu frase original junto a la corregida, con la explicación en español.

![A conversation turn: the learner's sentence with the wrong part struck through, the character's reply and a correction card](docs/media/demo-corrections.webp)

_The scripted example chat (no live AI): the learner's sentence, the reply and a correction card._

## What it does

- **Speak or type.** The browser records up to 30 s per turn and the API transcribes it with Whisper.
  If the server transcription hits its limit or quota, the app falls back to the browser's own dictation.
- **The character answers in English**, streamed word by word and read aloud with the browser's
  `speechSynthesis`.
- **Corrections show what to change**: the original fragment struck through, the fix and a short
  explanation in Spanish. Each one can be played aloud.
- **Help when you get stuck**: "give me an idea" and "how do I say…?".
- **An end-of-session summary.** Saving your sentences for 7 days for an AI summary is opt-in. With
  it off, nothing is stored on the server and the summary is built in the browser.
- **Consent first.** Nothing is sent to an AI provider until you accept, and there is a
  [privacy policy](https://speak.easysolutions.cl/privacidad) in Spanish.

![Home screen: choose a situation and a level](docs/media/home.webp)

## How it works

```mermaid
flowchart LR
  B["Browser<br/>Next.js · MediaRecorder · speechSynthesis"]
  subgraph Server["Dokploy (Docker Swarm) behind Traefik"]
    W["web<br/>Next.js standalone"]
    A["api<br/>NestJS"]
    D[("PostgreSQL<br/>quota usage · opt-in sessions")]
  end
  subgraph LLM["Free tiers only"]
    G["Groq<br/>Whisper · gpt-oss-20b / 120b"]
    M["Google AI Studio<br/>Gemini Flash-Lite"]
    O["OpenRouter<br/>:free models"]
  end
  B -- "/" --> W
  B -- "/api (SSE)" --> A
  A --> D
  A -- "1st" --> G
  A -. "fallback" .-> M
  A -. "fallback" .-> O
```

1. The web and the API share one host: Traefik sends `/api` to the API and everything else to the web.
2. `POST /api/transcribe` checks type, size and duration of the audio, reserves quota and calls Groq Whisper.
3. `POST /api/chat` builds the prompt for the scenario and level from versioned files, keeps only
   the last turns as context and streams the reply over SSE. The corrections come back as JSON that
   is validated with zod before it reaches the UI.
4. Every call goes through a `QuotaService` that **reserves quota in Postgres before calling** a
   provider. If a model is out of budget, returns 429 or 5xx, or times out, the router moves to the next one.
5. When saving is on, `POST /api/sessions` creates a session and each chat turn is stored in it
   for 7 days (a job deletes them afterwards). `POST /api/sessions/:id/summary` writes the summary.

## Technical decisions

The full reasoning is in [`docs/adr/`](docs/adr). In short:

- **Free tiers only, with a budget of my own** ([ADR 0003](docs/adr/0003-free-tier-quota-and-fallback.md)).
  Limits per provider, model and metric (requests, tokens, audio seconds) sit at ~80 % of the real
  free quota. The API refuses to start if a configured model is not on the free allow-list, and
  OpenRouter's price is checked at boot. When everything runs out, the user gets a polite message
  and the scripted demo instead of a bill.
- **The OpenAI SDK behind a `LlmProvider` interface.** Groq, Gemini and OpenRouter all speak the
  OpenAI API, so switching provider is a `baseURL` and a model name.
- **SSE instead of WebSockets.** The reply only flows one way, and SSE works through Traefik with no extra setup.
- **NestJS in layers with Prisma behind repositories** ([ADR 0002](docs/adr/0002-nestjs-prisma-postgresql.md)).
  Thin controllers, class-validator DTOs on every endpoint, one global error format.
- **Persistence is opt-in** ([ADR 0005](docs/adr/0005-session-persistence.md),
  [ADR 0006](docs/adr/0006-consent-and-optional-persistence.md)). A chat turn without a session
  stores nothing. Sessions use a random token that is kept only as a hash.
- **One host on Dokploy** ([ADR 0004](docs/adr/0004-deploy-on-dokploy.md)). The browser talks to one origin; CORS stays on as a safety net
  (locked to `WEB_ORIGIN`); migrations run when the API starts; graceful shutdown lets open streams finish.
- **Monorepo with npm workspaces and Turborepo** ([ADR 0001](docs/adr/0001-monorepo-npm-workspaces-turborepo.md)).
  The request and response types live in `packages/shared` and both apps use them.

## Stack

TypeScript (strict) · Node 24 · NestJS 12 · Next.js 16 · Tailwind CSS 4 · PostgreSQL 17 · Prisma 7 ·
OpenAI SDK · zod · Jest + Supertest · Vitest · Docker · GitHub Actions (lint, typecheck, tests, e2e,
build, `npm audit`, gitleaks, image smoke tests) · Dokploy.

## Run it locally

You need Node 24, Docker (for Postgres) and a free [Groq](https://console.groq.com) key. Gemini and
OpenRouter are optional.

```bash
git clone https://github.com/ErnestoDiazM/speakEnglish.git && cd speakEnglish
npm ci
cp .env.example .env    # set GROQ_API_KEY and APP_REQUESTS_PER_DAY (e.g. 100)
npm run db:up && npm run db:deploy -w @speak/api
npm run dev             # web on http://localhost:3000, api on http://localhost:3001
```

With no key the API still starts, but chat is unavailable. The scripted example chat always works.

Checks: `npm run lint`, `npm run typecheck`, `npm test` and `npm run test:e2e -w @speak/api`
(needs the database). The tests never call a real LLM.

Deploying to Dokploy is covered step by step in [`docs/deploy-dokploy.md`](docs/deploy-dokploy.md).

## Known limits

- **It depends on free quotas.** On a busy day the demo can run out until the providers reset.
  There are also per-IP limits per hour and per day.
- **Free tiers may train on what you send.** Groq, Google and OpenRouter can use the text on their
  free plans. Do not share personal data; the app says so before you start.
- **Transcription is Groq only.** Gemini does not accept the browser's webm/mp4 audio, so when Groq
  hits its limit the app uses the browser's dictation (quality varies by browser); other errors only show a notice.
- **Not tested yet** on Safari/iOS or with screen readers (NVDA, VoiceOver).
- **The UI is in Spanish**, for Spanish speakers learning English.
- **One API replica**, because migrations run at start-up. Enough for a demo, not for real traffic.

## License and author

[MIT](LICENSE). Made by **Ernesto Díaz**, [easysolutions.cl/ernestodiaz](https://easysolutions.cl/ernestodiaz).
Security issues: see [SECURITY.md](SECURITY.md).

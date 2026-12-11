# Changelog

All notable changes to this project are listed here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow
[Semantic Versioning](https://semver.org/).

## [1.0.0] - 2026-12-10

First public release. Live at [speak.easysolutions.cl](https://speak.easysolutions.cl).

### Practice

- Four situations (job interview, restaurant, small talk, tech meeting) and three levels (A2, B1, C1).
- Speak or type each turn. Audio is capped at 30 s and transcribed with Groq Whisper. If the server
  transcription hits its limit or quota (429), or the browser cannot record, the app switches to the
  browser's dictation.
- The character's reply streams over SSE and is read aloud with the browser's `speechSynthesis`.
- Corrections show the original fragment, the fix and an explanation in Spanish. The JSON is
  validated with zod before it reaches the UI.
- "Give me an idea" and "how do I say…?" hints.
- A scripted example chat that sends nothing to any provider.
- An end-of-session summary: built in the browser, or by the AI if the learner chose to save their sentences.

### Free tiers only

- Chat fallback chain: Groq `gpt-oss-20b` → Groq `gpt-oss-120b` → Gemini Flash-Lite → OpenRouter `:free`.
- A daily budget of our own per provider, model and metric, at ~80 % of each free quota. Quota is
  reserved in Postgres before every call. When a provider answers 429, its `Retry-After` is
  respected and it is skipped until it resets.
- The API refuses to start with a model outside the free allow-list, and checks OpenRouter's price
  at boot.
- A global daily cap, per-IP hourly limits, a per-client daily cap and concurrency limits, with a
  friendly message and `Retry-After` when they are reached.

### Privacy

- Nothing is sent to an AI provider until the learner accepts. There is a privacy policy page
  written for Chilean law.
- Saving sentences is opt-in and off by default. Saved sessions are deleted after 7 days and can be
  deleted from the summary. Session tokens are stored only as SHA-256 hashes. Client IPs are kept
  only as keyed hashes.
- No cookies, analytics or ads.

### Operations

- Docker images for the API and the web, deployed on Dokploy behind Traefik on a single host
  (`/api` goes to the API).
- Migrations run when the API starts. Liveness and readiness endpoints. JSON logs with a request
  id. Open streams are drained before shutdown.
- Security headers on the web and a Content-Security-Policy limited to the site and the API origin
  (no `unsafe-eval` in production). Helmet, CORS locked to the web origin and a
  validated environment on the API.
- CI runs lint, typecheck, unit and e2e tests, build, `npm audit`, gitleaks over the whole history
  and smoke tests of both images. Base images are pinned by digest and updated by Dependabot.

[1.0.0]: https://github.com/ErnestoDiazM/speakEnglish/releases/tag/v1.0.0

# ADR 0003: Free-tier only, own daily quota and provider fallback

- Status: Accepted
- Date: 2026-12-09

## Context

The project must cost nothing. Every LLM and speech-to-text provider is used on its free tier, and
the app must never exceed any provider's daily free quota. Free limits change without notice.

## Decision

- **Providers (free tiers only, no billing configured, no payment method on any account):**
  Groq, Google AI Studio (Gemini free tier), OpenRouter (`:free` models only, verified with zero
  pricing at startup). GitHub Models was retired in July 2026 and is not used.
  All are called through the official OpenAI SDK with a configurable `baseURL`.
- **Own daily budget per provider, model and metric** (requests, tokens, audio seconds): Groq
  limits each model separately. Defaults live in code at about 80 % of the free limit, with an
  optional `QUOTA_OVERRIDES` environment variable. Published free limits are incomplete, so the
  real limits shown in each provider console must be checked before deploying.
- **Reserve before calling:** `QuotaService.reserve()` atomically increments usage in PostgreSQL
  only if it stays within budget; `settle()` adjusts with the real usage after the response.
  If the reservation fails, the call is not made. If the database is unavailable, access fails closed.
- **Provider signals:** rate-limit headers and HTTP 429 mark a provider as exhausted until its reset.
- **Day boundary per provider:** each provider defines its own reset time zone; it is not global.
- **Fallback chains:**
  - Chat: Groq `openai/gpt-oss-20b` → Groq `openai/gpt-oss-120b` → Gemini Flash-Lite →
    OpenRouter `:free`.
  - Speech to text: Groq Whisper (`whisper-large-v3-turbo`) → browser Web Speech API. Gemini was
    ruled out for server-side STT: its OpenAI-compatible endpoint only accepts wav/mp3, browsers
    record webm/opus or mp4, and converting would need ffmpeg (a heavy extra dependency in the
    image). When Groq has no quota or answers 429, the API replies 429 `QUOTA_EXHAUSTED` with
    `Retry-After` and the frontend switches to the Web Speech API.
  - Text to speech: browser `speechSynthesis` (no quota).
  - All exhausted: a friendly "today's free quota is used up" response with `Retry-After`.
- **Allow-list of free models** in code; the API refuses to start if a configured model is not on it.
- **Savings:** global daily cap, per-IP throttling, audio ≤ 30 s per turn, bounded `max_tokens`,
  a daily audio cap per client (quota provider `client`, keyed by a truncated HMAC-SHA256 of the IP,
  never the IP itself; `TRANSCRIBE_CLIENT_AUDIO_SECONDS_PER_DAY`, default 600 s, answers 429
  `CLIENT_DAILY_LIMIT`; the hash is an HMAC with `CLIENT_HASH_SECRET`; old client rows are purged
  in phase 4), a daily cap of text operations per client (chat turns and hints share it; metric
  `REQUESTS` of the `client` provider, `CLIENT_TEXT_REQUESTS_PER_DAY`, default 120, reserved before
  calling the router and not charged when every provider was exhausted), only the last N turns sent as context. CI uses a fake provider and
  blocks outbound network.

## Alternatives considered

- **In-memory counters**: lost on restart and wrong with more than one replica.
- **Redis**: one more piece of infrastructure for no gain at this scale.
- **Relying only on provider 429s**: the limit would be crossed before reacting.

## Consequences

- One database write per call, accepted.
- The allow-list and budgets must be reviewed whenever providers change their free tiers.
- Free tiers (e.g. Gemini) may use prompts for training: users of the demo are told not to share
  sensitive data.

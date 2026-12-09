# ADR 0003: Free-tier only, own daily quota and provider fallback

- Status: Accepted
- Date: 2026-12-09

## Context
The project must cost nothing. Every LLM and speech-to-text provider is used on its free tier, and
the app must never exceed any provider's daily free quota. Free limits change without notice.

## Decision
- **Providers (free tiers only, no billing configured, no payment method on any account):**
  Groq, Google AI Studio (Gemini free tier), OpenRouter (`:free` models only), GitHub Models.
  All are called through the official OpenAI SDK with a configurable `baseURL`.
- **Own daily budget per provider and metric** (requests, tokens, audio seconds), configured by
  environment variables at about 80 % of the real free limit.
- **Reserve before calling:** `QuotaService.reserve()` atomically increments usage in PostgreSQL
  only if it stays within budget; `settle()` adjusts with the real usage after the response.
  If the reservation fails, the call is not made. If the database is unavailable, access fails closed.
- **Provider signals:** rate-limit headers and HTTP 429 mark a provider as exhausted until its reset.
- **Day boundary per provider:** each provider defines its own reset time zone; it is not global.
- **Fallback chains:**
  - Chat: Groq → Gemini → OpenRouter `:free` → GitHub Models.
  - Speech to text: Groq Whisper → Gemini (audio input) → browser Web Speech API.
  - Text to speech: browser `speechSynthesis` (no quota).
  - All exhausted: a friendly "today's free quota is used up" response with `Retry-After`.
- **Allow-list of free models** in code; the API refuses to start if a configured model is not on it.
- **Savings:** global daily cap, per-IP throttling, audio ≤ 30 s per turn, bounded `max_tokens`,
  only the last N turns sent as context. CI uses a fake provider and blocks outbound network.

## Alternatives considered
- **In-memory counters**: lost on restart and wrong with more than one replica.
- **Redis**: one more piece of infrastructure for no gain at this scale.
- **Relying only on provider 429s**: the limit would be crossed before reacting.

## Consequences
- One database write per call, accepted.
- The allow-list and budgets must be reviewed whenever providers change their free tiers.
- Free tiers (e.g. Gemini) may use prompts for training: users of the demo are told not to share
  sensitive data.

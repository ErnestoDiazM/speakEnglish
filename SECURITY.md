# Security policy

speak-english is a portfolio project with a public demo. Only the latest version on `main` is
supported.

## Reporting a vulnerability

Please do not open a public issue. Use GitHub's private vulnerability reporting
(**Security → Report a vulnerability** in this repository). You can expect a first answer within a
week.

In scope: the API (`apps/api`), the web app (`apps/web`) and the deployment files.
Out of scope: the third-party LLM and speech providers, and volume or denial-of-service tests
against the public demo. It runs on free daily quotas and is rate limited on purpose.

## What the demo does with your data

- Audio is sent to Groq for transcription and is not stored.
- Conversation text is sent to free-tier LLM providers (Groq, Google AI Studio, OpenRouter), which
  may use it to improve their models. Do not share personal data.
- Sentences and corrections are kept for 7 days to build the session summary, and can be deleted
  from the summary.
- Client IPs are never stored in clear text: quotas use a keyed hash (HMAC-SHA256).
- API keys live only on the server, as environment variables.

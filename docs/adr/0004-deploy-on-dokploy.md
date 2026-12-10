# ADR 0004: Deploy on Dokploy

- Status: Accepted
- Date: 2026-12-09
- Updated: 2026-12-10 (same-origin routing, readiness, graceful shutdown, proxy trust)

## Context

The author already runs a Dokploy server (it hosts easysolutions.cl). Deployment must add no cost.
Each portfolio project gets its own subdomain, so projects do not share an origin (storage, cookies,
CSP) and can be deployed or removed independently. Cloudflare serves DNS only (no proxy).

## Decision

- Two Docker applications (API and web), multi-stage images built from the monorepo root with
  `turbo prune`, running as a non-root user under `tini`.
- One host: `speak.easysolutions.cl`. Traefik routes the `/api` path prefix to the API (without
  stripping it: Nest already uses the global `api` prefix) and everything else to the web app.
  The browser calls the API on the same origin (`NEXT_PUBLIC_API_URL` = the site URL), so the SSE
  stream is never proxied through Next.js rewrites, which may buffer it.
- The API port is not published on the host; only Traefik reaches it. `TRUST_PROXY_HOPS=1`
  (Traefik is the only hop), so per-IP limits see the real client and `X-Forwarded-For` cannot be
  spoofed past it.
- PostgreSQL as a Dokploy database service with a persistent volume, reached by its internal host.
- Secrets only as Dokploy environment variables at runtime; never in build args or image layers.
- `prisma migrate deploy` when the API starts (single replica).
- `GET /api/health` is liveness (no database; used by the image `HEALTHCHECK`).
  `GET /api/health/ready` is readiness (database ping; 503 while draining) for Dokploy.
- On SIGTERM the API rejects new streams with 503 and waits up to 25 s for in-flight ones, so the
  stop grace period must be about 40 s.
- Step-by-step guide: `docs/deploy-dokploy.md`.

## Alternatives considered

- **Vercel, Railway, Fly.io**: different limits or costs, and inconsistent with the existing setup.
- **One image with both apps**: simpler to deploy but couples releases and scaling.
- **API on its own subdomain over CORS** (the original decision): works, but needs CORS and a
  second certificate, and `api.easysolutions.cl` already belongs to another project.
- **All projects under `projects.easysolutions.cl/<slug>`**: one origin shared by every project,
  plus `basePath` in each Next app and path stripping in Traefik.

## Consequences

- Full control and no extra cost.
- Database backups must be scheduled in Dokploy.
- Migrations on startup are fine for one replica; with more replicas they must move to a deploy step.
- If Cloudflare's proxy is ever enabled, `TRUST_PROXY_HOPS` must become 2 and SSE needs a heartbeat
  (Cloudflare closes idle connections after 100 s).

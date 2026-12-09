# ADR 0004: Deploy on Dokploy

- Status: Accepted
- Date: 2026-12-09

## Context
The author already runs a Dokploy server (it hosts easysolutions.cl). Deployment must add no cost.

## Decision
- Two Docker applications (API and web), multi-stage images built from the monorepo root with
  `turbo prune`, running as a non-root user.
- PostgreSQL as a Dokploy database service with a persistent volume.
- Secrets only as Dokploy environment variables at runtime; never in build args or image layers.
- `prisma migrate deploy` when the API starts (single replica).
- Health check at `GET /api/health`.
- The web app calls the API directly over CORS (`NEXT_PUBLIC_API_URL`), because proxying SSE through
  Next.js rewrites may buffer the stream.

## Alternatives considered
- **Vercel, Railway, Fly.io**: different limits or costs, and inconsistent with the existing setup.
- **One image with both apps**: simpler to deploy but couples releases and scaling.

## Consequences
- Full control and no extra cost.
- Database backups must be scheduled in Dokploy.
- Migrations on startup are fine for one replica; with more replicas they must move to a deploy step.

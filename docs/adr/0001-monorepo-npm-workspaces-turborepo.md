# ADR 0001: Monorepo with npm workspaces and Turborepo

- Status: Accepted
- Date: 2026-12-09

## Context
The web client, the API and their shared contracts evolve together and are published as a single
public repository for the portfolio.

## Decision
Use npm workspaces (`apps/*`, `packages/*`) orchestrated by Turborepo:
- `apps/api` (`@speak/api`): NestJS API.
- `apps/web` (`@speak/web`): Next.js client.
- `packages/shared` (`@speak/shared`): types and constants only, compiled with `tsc` to `dist/` and
  consumed compiled by the API and the web app.

Turborepo runs `build`, `lint`, `typecheck` and `test` across packages with dependency ordering
(`^build`) and local caching.

## Alternatives considered
- **Two repositories**: duplicated contracts or a published package to maintain.
- **pnpm or Nx**: valid, but npm is already the project tool and Nx is excessive for three packages.
- **npm workspaces without Turborepo**: no task graph or caching.

## Consequences
- One CI pipeline and shared types between API and client.
- `shared` must build before its consumers; Docker images use `turbo prune` to copy only what each
  app needs.
- One extra dev dependency (Turborepo).

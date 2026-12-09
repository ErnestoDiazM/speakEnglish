# ADR 0002: NestJS, Prisma and PostgreSQL for the backend

- Status: Accepted
- Date: 2026-12-09

## Context
The API needs clear layering (controllers, services, repositories), input validation, rate limiting,
streaming responses (SSE) and persistence for quota usage and practice sessions. A later project of
the same portfolio (RAG) will need vector search.

## Decision
- **NestJS** with modules and dependency injection: `controllers → services → repositories`.
- Input DTOs validated with **class-validator**; output DTOs mapped explicitly; a global exception
  filter returns one error shape `{ statusCode, code, message, requestId }`.
- **PostgreSQL + Prisma 7** (pinned to a stable release, not a release candidate). The Prisma client
  lives behind a `PrismaModule` and is used only from repositories.
- **zod** only to validate structured output produced by the LLM, never for HTTP input.
- Prisma is introduced in phase 1, together with its first consumer (quota usage).

## Alternatives considered
- **Express 5 + zod**: simpler, but layering and DI would be hand-made.
- **TypeORM**: official Nest module and built-in repositories, but weaker typing of partial selects
  and relations, and less predictable migration generation.
- **SQLite**: zero setup, but it would not match production or support pgvector later.

## Consequences
- Strong typing end to end and predictable migrations (`prisma migrate deploy` on startup).
- Two validation libraries with a clear boundary: class-validator at the HTTP edge, zod at the LLM edge.
- Vector search (pgvector) will require raw SQL through repositories.

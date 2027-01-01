# Contexto de build: RAIZ del monorepo.
#   docker build -f apps/api/Dockerfile -t speak-api .
# Imagen base fijada por version y digest; Dependabot (docker) propone las actualizaciones.

# 1) Subconjunto del monorepo que necesita @speak/api
FROM node:24.24.0-alpine3.25@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS pruner
WORKDIR /repo
RUN npm install -g turbo@2.11.14
COPY . .
RUN turbo prune @speak/api --docker

# 2) Build completo (con devDependencies)
FROM node:24.24.0-alpine3.25@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS builder
WORKDIR /repo
COPY --from=pruner /repo/out/json/ .
RUN npm ci
COPY --from=pruner /repo/out/full/ .
# turbo prune no incluye configs raiz compartidas
COPY --from=pruner /repo/tsconfig.base.json ./
RUN npx turbo run build --filter=@speak/api

# 3) Solo dependencias de produccion
FROM node:24.24.0-alpine3.25@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS deps
WORKDIR /repo
COPY --from=pruner /repo/out/json/ .
RUN npm ci --omit=dev && npm cache clean --force

# 4) Runtime minimo, no root
FROM node:24.24.0-alpine3.25@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS runner
ENV NODE_ENV=production PORT=3001
# tini as PID 1 forwards SIGTERM; without it the `sh -c` below would ignore it during the migration.
RUN apk add --no-cache tini
WORKDIR /app
COPY --from=deps --chown=node:node /repo/node_modules ./node_modules
COPY --from=builder --chown=node:node /repo/packages/shared/package.json ./packages/shared/package.json
COPY --from=builder --chown=node:node /repo/packages/shared/dist ./packages/shared/dist
COPY --from=builder --chown=node:node /repo/apps/api/package.json ./apps/api/package.json
# dist ya incluye el cliente de Prisma generado (src/generated se compila con el resto)
COPY --from=builder --chown=node:node /repo/apps/api/dist ./apps/api/dist
COPY --from=builder --chown=node:node /repo/apps/api/prisma ./apps/api/prisma
COPY --from=builder --chown=node:node /repo/apps/api/prisma.config.ts ./apps/api/prisma.config.ts
USER node
WORKDIR /app/apps/api
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3001)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
# -g: la senal llega a todo el grupo (prisma migrate y luego node), no solo al shell.
ENTRYPOINT ["/sbin/tini", "-g", "--"]
# Migra antes de arrancar (replica unica, ver ADR 0004). Si la migracion falla, el contenedor no arranca.
CMD ["sh", "-c", "../../node_modules/.bin/prisma migrate deploy && exec node dist/main.js"]

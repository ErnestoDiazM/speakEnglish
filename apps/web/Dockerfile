# Contexto de build: RAIZ del monorepo.
#   docker build -f apps/web/Dockerfile -t speak-web \
#     --build-arg NEXT_PUBLIC_API_URL=https://api.example.com .
# NEXT_PUBLIC_API_URL es publica (queda embebida en el bundle del navegador): nunca poner secretos aqui.
ARG NODE_VERSION=24-alpine

FROM node:${NODE_VERSION} AS pruner
WORKDIR /repo
RUN npm install -g turbo@2.11.14
COPY . .
RUN turbo prune @speak/web --docker

FROM node:${NODE_VERSION} AS builder
WORKDIR /repo
ARG NEXT_PUBLIC_API_URL=http://localhost:3001
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL} \
    NEXT_TELEMETRY_DISABLED=1
COPY --from=pruner /repo/out/json/ .
RUN npm ci
COPY --from=pruner /repo/out/full/ .
# turbo prune no incluye configs raiz compartidas
COPY --from=pruner /repo/tsconfig.base.json ./
# public/ es opcional en el repo; se garantiza para que el COPY del runner no falle
RUN mkdir -p apps/web/public && npx turbo run build --filter=@speak/web

FROM node:${NODE_VERSION} AS runner
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=builder --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=builder --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=node:node /repo/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node", "apps/web/server.js"]

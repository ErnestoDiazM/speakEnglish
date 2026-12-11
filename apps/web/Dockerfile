# Contexto de build: RAIZ del monorepo.
#   docker build -f apps/web/Dockerfile -t speak-web \
#     --build-arg NEXT_PUBLIC_API_URL=https://speak.example.com \
#     --build-arg NEXT_PUBLIC_REPO_URL=https://github.com/<usuario>/<repo> .
# Imagen base fijada por version y digest; Dependabot (docker) propone las actualizaciones.
# NEXT_PUBLIC_API_URL es OBLIGATORIA: se embebe en el bundle y fija el connect-src de la CSP; sin ella
# la web quedaria apuntando a localhost. El build falla con un mensaje claro si falta o no es una URL.
# NEXT_PUBLIC_REPO_URL es opcional (enlace "Ver codigo"; sin ella no se muestra).
# Ambas son publicas (quedan en el bundle del navegador): nunca poner secretos aqui.

FROM node:24.24.0-alpine3.25@sha256:0b019592717d952c939500c73f855a8441f7b6d0b9ad4b4cdcaf086c7de477c4 AS pruner
WORKDIR /repo
RUN npm install -g turbo@2.11.14
COPY . .
RUN turbo prune @speak/web --docker

FROM node:24.24.0-alpine3.25@sha256:0b019592717d952c939500c73f855a8441f7b6d0b9ad4b4cdcaf086c7de477c4 AS builder
WORKDIR /repo
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_REPO_URL=
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL} \
    NEXT_PUBLIC_REPO_URL=${NEXT_PUBLIC_REPO_URL} \
    NEXT_TELEMETRY_DISABLED=1
# Falla temprano (antes de npm ci) si falta la URL de la API.
RUN node -e "try{new URL(process.env.NEXT_PUBLIC_API_URL)}catch{console.error('ERROR: falta --build-arg NEXT_PUBLIC_API_URL=https://speak.tudominio.com (URL valida de la API). Sin ella la CSP y el cliente apuntarian a localhost.');process.exit(1)}"
COPY --from=pruner /repo/out/json/ .
RUN npm ci
COPY --from=pruner /repo/out/full/ .
# turbo prune no incluye configs raiz compartidas
COPY --from=pruner /repo/tsconfig.base.json ./
# public/ es opcional en el repo; se garantiza para que el COPY del runner no falle
RUN mkdir -p apps/web/public && npx turbo run build --filter=@speak/web

FROM node:24.24.0-alpine3.25@sha256:0b019592717d952c939500c73f855a8441f7b6d0b9ad4b4cdcaf086c7de477c4 AS runner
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

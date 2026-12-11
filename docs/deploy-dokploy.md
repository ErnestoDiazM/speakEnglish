# Despliegue en Dokploy

Guía paso a paso para publicar speak-english en `https://speak.easysolutions.cl`. Contexto y motivos:
[ADR 0004](adr/0004-deploy-on-dokploy.md).

```
Navegador ──HTTPS──> Traefik (Dokploy)
                       ├─ speak.easysolutions.cl/api/*  ──> app API  (puerto 3001) ──> Postgres (servicio Dokploy)
                       └─ speak.easysolutions.cl/*      ──> app web  (puerto 3000)
```

Los nombres de campos de Dokploy están tomados de su documentación y esquema; la interfaz cambia entre
versiones, así que los puntos marcados **(verificar)** conviene comprobarlos en tu instancia.

## 0. Prerrequisitos

- Dokploy operativo, con Traefik y Let's Encrypt funcionando, y el repo accesible desde Dokploy
  (GitHub App o repo público).
- Un proyecto en Dokploy para esta app (p. ej. `speak-english`).
- Al menos **una** key de LLM gratuita (Groq recomendada). En producción la API **no arranca** sin
  ninguna (`GROQ_API_KEY`, `GEMINI_API_KEY` u `OPENROUTER_API_KEY`). Nunca configures facturación.
- Un secreto para `CLIENT_HASH_SECRET` (>= 32 caracteres):
  `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`

## 1. DNS (Cloudflare)

1. Crea el registro `A speak -> <IP-del-servidor>` (la misma IP que `easysolutions.cl`) en modo **DNS only** (nube gris, sin proxy).
2. Comprueba: `nslookup speak.easysolutions.cl` devuelve esa IP. Let's Encrypt lo necesita antes de emitir.

Si algún día activas el proxy de Cloudflare: `TRUST_PROXY_HOPS=2` y la API necesita un latido SSE (ADR 0004).

## 2. Base de datos

1. En el proyecto: **Create Service -> Database -> PostgreSQL 17**. Anota usuario, contraseña y base.
2. Deja el puerto externo **sin** configurar (no lo expongas).
3. Copia la **Internal Connection URL** (host interno, no el público). Será `DATABASE_URL`.
4. **Backups**: en la pestaña de backups del servicio configura un destino S3-compatible y una
   programación (p. ej. diaria) **(verificar)**. Haz un backup manual y prueba restaurarlo una vez.

## 3. App API

1. **Create Service -> Application**, nombre `speak-api`. Fuente: GitHub, rama `main`.
2. **Build Type: Dockerfile**. `Dockerfile Path` = `apps/api/Dockerfile`, `Docker Context Path` = `.`
   (la raíz del monorepo; el Dockerfile usa `turbo prune`). Sin `Docker Build Stage`.
3. **Environment** (variables de runtime). Marca como secretas las que lo son:

   | Variable               | Valor                                                     | Secreta                   |
   | ---------------------- | --------------------------------------------------------- | ------------------------- |
   | `DATABASE_URL`         | URL interna de Postgres del paso 2                        | **Sí** (lleva contraseña) |
   | `WEB_ORIGIN`           | `https://speak.easysolutions.cl`                          | No                        |
   | `CLIENT_HASH_SECRET`   | secreto de >= 32 caracteres                               | **Sí**                    |
   | `APP_REQUESTS_PER_DAY` | tope global diario, p. ej. `300` (obligatorio, >= 1)      | No                        |
   | `GROQ_API_KEY`         | key de Groq (tier gratuito)                               | **Sí**                    |
   | `GEMINI_API_KEY`       | opcional; key de AI Studio **sin facturación**            | **Sí**                    |
   | `OPENROUTER_API_KEY`   | opcional; solo modelos `:free`                            | **Sí**                    |
   | `LLM_PROVIDERS`        | p. ej. `groq,gemini,openrouter` (solo los que tengan key) | No                        |
   | `TRUST_PROXY_HOPS`     | `1` (Traefik es el único salto)                           | No                        |

   `NODE_ENV=production` y `PORT=3001` ya vienen en la imagen. Opcionales con valor por defecto (ver
   `.env.example`): `QUOTA_OVERRIDES`, `RATE_LIMIT_PER_IP_PER_HOUR`, `CHAT_RATE_LIMIT_PER_HOUR`,
   `HINT_RATE_LIMIT_PER_HOUR`, `TRANSCRIBE_RATE_LIMIT_PER_HOUR`, `CHAT_MAX_CONCURRENT`,
   `TRANSCRIBE_MAX_CONCURRENT`, `TRANSCRIBE_CLIENT_AUDIO_SECONDS_PER_DAY`,
   `CLIENT_TEXT_REQUESTS_PER_DAY`, `SESSIONS_PER_CLIENT_PER_DAY`, `SESSIONS_PER_DAY`,
   `SESSION_RATE_LIMIT_PER_HOUR`, `SUMMARIES_PER_DAY`, `SESSION_RETENTION_DAYS`, `RETENTION_ENABLED`,
   `LLM_TIMEOUT_MS`, `LLM_MAX_TOKENS`. En producción `LLM_VERIFY_FREE_MODELS=false` se ignora: si
   OpenRouter está en la cadena, su precio 0/0 se verifica por red en cada arranque.
   Dokploy cifra las variables en su base, pero ninguna secreta debe ir en el repo, en build args ni en capas
   de la imagen. Deja **desactivado** _Create Environment File_: escribe un `.env` con las
   variables **(verificar)**, y no hace falta: ya llegan al contenedor en runtime.

4. **Domains -> Add Domain**:
   - `Host`: `speak.easysolutions.cl`
   - `Path`: `/api`
   - `Internal Path`: vacío
   - **`Strip Path`: desactivado** (Nest ya usa el prefijo global `api`; si se quita, todo da 404)
   - `Container Port`: `3001`
   - `HTTPS`: activado, `Certificate Provider`: Let's Encrypt
     Traefik da prioridad a la regla más larga, así que `/api` gana a la ruta raíz de la web.
5. **Advanced -> Ports**: déjalo **vacío**. `Container Port` del dominio no publica nada en el host.
6. **Advanced -> Cluster Settings**:
   - `Replicas`: `1` (las migraciones corren al arrancar; ADR 0004).
   - **Swarm Settings -> Health Check** (tiempos en **nanosegundos**; usa `wget` de busybox, la
     imagen no trae `curl`):
     ```json
     {
       "Test": ["CMD", "wget", "-q", "-O", "/dev/null", "http://127.0.0.1:3001/api/health/ready"],
       "Interval": 15000000000,
       "Timeout": 5000000000,
       "StartPeriod": 40000000000,
       "Retries": 3
     }
     ```
     Atención: readiness consulta la base. Si Postgres se cae más de ~45 s, Swarm marcará la API
     como unhealthy y la reiniciará. Si prefieres que un fallo de la base no reinicie la API, borra
     este campo: se usa el `HEALTHCHECK` de la imagen, que apunta a `/api/health` (liveness, sin base).
   - **Update Config**: `Order` = `stop-first` (evita dos API migrando a la vez), `FailureAction` =
     `rollback`. Implica unos segundos de corte en cada despliegue.
   - **Stop grace period ~ 40 s** (la API drena streams hasta 25 s tras SIGTERM; el valor por defecto
     de Swarm es 10 s y mataría los streams). El esquema de Dokploy tiene el campo `stopGracePeriodSwarm`;
     busca "Stop Grace Period" en Swarm Settings **(verificar: no aparece en la documentación oficial)**.
     Si tu versión no lo muestra, fija el valor a mano en el servidor:
     `docker service update --stop-grace-period 40s <nombre-del-servicio>`. Dokploy puede revertirlo en
     el siguiente despliegue; tras cada deploy repite el comando o actualiza Dokploy.
     Después de cambiar Cluster Settings pulsa **Redeploy**.
7. No actives _Auto Deploy_ hasta tener el primer despliegue estable (después puedes ligarlo a `main`).

## 4. App web

1. **Create Service -> Application**, nombre `speak-web`, misma fuente.
2. **Build Type: Dockerfile**. `Dockerfile Path` = `apps/web/Dockerfile`, `Docker Context Path` = `.`
3. **Environment -> Build Time Arguments** (Dockerfile ARG; son **públicos**, quedan en el bundle):
   - `NEXT_PUBLIC_API_URL=https://speak.easysolutions.cl` (obligatorio; sin él el build falla)
   - `NEXT_PUBLIC_REPO_URL=https://github.com/<usuario>/<repo>` (opcional)
     Cambiarlos exige **reconstruir** la imagen. No hay variables de runtime ni secretos en la web.
     **No los pongas en Environment**: ahí solo existen en runtime, el build no los ve y falla con
     `ERROR: falta --build-arg NEXT_PUBLIC_API_URL`. _Create Environment File_ también desactivado.
4. **Domains -> Add Domain**: `Host` `speak.easysolutions.cl`, `Path` `/`, `Strip Path` desactivado,
   `Container Port` `3000`, HTTPS con Let's Encrypt.
5. Sin puertos publicados. 1 réplica. El `HEALTHCHECK` de la imagen (`/`) basta.

## 5. Orden de despliegue

1. Postgres (paso 2) en estado _running_.
2. API: despliega y espera a que el log muestre las migraciones aplicadas y `Nest application successfully started`.
3. Web: despliega.
4. Comprueba el certificado (candado) en `https://speak.easysolutions.cl`.

## 6. Verificación posterior

```bash
# 1. Readiness: 200 y base alcanzable
curl -fsS https://speak.easysolutions.cl/api/health/ready

# 2. La web responde y apunta a la misma origin
curl -sI https://speak.easysolutions.cl/ | grep -i -E "^HTTP|content-security-policy"

# 3. X-Forwarded-For falso no cambia el cliente: POST /api/hint tiene limite de 10/h por IP
#    (el guard cuenta antes de validar el cuerpo, asi que no se llama a ningun LLM).
#    Si el XFF falso se respetara, cada peticion parecería una IP nueva y nunca llegaría el 429.
for i in $(seq 1 12); do
  curl -s -o /dev/null -w "%{http_code} " -X POST https://speak.easysolutions.cl/api/hint \
    -H "Content-Type: application/json" -H "X-Forwarded-For: 203.0.113.$i" -d '{}'
done; echo
# Esperado: 400 las primeras 10 y 429 despues (con Retry-After). Consume tu cupo horario de /api/hint.
```

Además: en el navegador completa un turno de chat con el micrófono y comprueba en los logs de la API
(JSON, una línea por petición) que la IP registrada es la tuya y no `203.0.113.x`. Si ves 429 desde la
primera petición, o ninguno aunque cambies el XFF, revisa `TRUST_PROXY_HOPS`.

## 7. Rollback

- **Automático**: con `FailureAction=rollback` y el health check, Swarm vuelve a la versión anterior si
  la nueva no pasa a _healthy_. **Sin registry probablemente no sirve**: Dokploy construye la imagen en
  el servidor con el mismo tag en cada despliegue, así que la imagen anterior queda reemplazada
  **(verificar)**.
- **Manual por código (el camino sin registry)**: haz `git revert` del commit en `main` y redespliega,
  o redespliega el commit anterior desde **Deployments** **(verificar)**. Tarda lo que un build.
- **Manual por imagen (opcional)**: en la app, **Deployments -> Rollback Settings**, activa _Rollback_ y
  elige un registry (GHCR, Docker Hub...). Cada despliegue sube su imagen y aparece un botón
  **Rollback** por despliegue. Actívalo **antes** de necesitarlo.
- **Migraciones**: Prisma no revierte. Las migraciones deben ser compatibles hacia atrás (añadir antes
  de borrar). Si una migración rompió datos, restaura el backup de Postgres (paso 2) y redespliega la versión anterior.
- Cambiar `NEXT_PUBLIC_API_URL` también requiere reconstruir la web, no solo reiniciar.

## 8. Rotar keys y secretos

1. Genera la key nueva en la consola del proveedor (Groq, AI Studio, OpenRouter) o `CLIENT_HASH_SECRET` nuevo.
2. Actualiza la variable en **Environment** de `speak-api` y pulsa **Redeploy** (las variables se leen al arrancar).
3. Comprueba `/api/health/ready` y un turno de chat; revoca la key antigua en la consola del proveedor.
4. Rotar `CLIENT_HASH_SECRET` reinicia los contadores por cliente (los hashes antiguos dejan de coincidir): úsalo
   también si crees que se filtró. Rotar la contraseña de Postgres exige cambiarla en el servicio y en `DATABASE_URL`.
5. Si una key llegó a un commit o a un log: rótala primero, limpia después. El CI corre gitleaks sobre todo el historial.

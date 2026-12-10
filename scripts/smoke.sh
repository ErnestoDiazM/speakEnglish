#!/usr/bin/env bash
# Smoke test de las imagenes de produccion. Lo usa el CI y se puede correr en local:
#   docker build -f apps/api/Dockerfile -t speak-api:smoke .
#   docker build -f apps/web/Dockerfile -t speak-web:smoke --build-arg NEXT_PUBLIC_API_URL=https://speak.example.com .
#   scripts/smoke.sh api speak-api:smoke
#   scripts/smoke.sh web speak-web:smoke https://speak.example.com
# Solo usa valores falsos de CI y nunca se llama a un LLM. En produccion la API exige al menos una key
# de proveedor para arrancar; se da una GROQ_API_KEY falsa (no se hace ninguna peticion de chat, y con
# LLM_PROVIDERS=groq tampoco hay verificacion de precios de OpenRouter por red).
set -euo pipefail

target="${1:?uso: smoke.sh api|web <imagen> [origen-esperado-en-CSP]}"
image="${2:?falta la imagen}"
expected_origin="${3:-https://speak.example.com}"

# Mantener igual que el service postgres de .github/workflows/ci.yml (Dependabot actualiza el workflow, no este script).
POSTGRES_IMAGE="postgres:17.12@sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9"
suffix="$$-$(date +%s)"
net="smoke-net-$suffix"
app="smoke-$target-$suffix"
db="smoke-db-$suffix"

cleanup() {
  docker rm -f "$app" "$db" >/dev/null 2>&1 || true
  docker network rm "$net" >/dev/null 2>&1 || true
}
trap cleanup EXIT

fail() {
  echo "SMOKE FALLO: $*" >&2
  echo "--- logs de $app ---" >&2
  docker logs "$app" 2>&1 | tail -n 60 >&2 || true
  exit 1
}

# Pide una URL desde DENTRO del contenedor (sin publicar puertos). Imprime "<status>" y, si se pide, un header.
http_status() { # <puerto> <ruta>
  docker exec "$app" node -e "fetch('http://127.0.0.1:$1$2').then(r=>{console.log(r.status)}).catch(()=>{console.log(0)})"
}

wait_for() { # <puerto> <ruta> <intentos>
  for _ in $(seq 1 "$3"); do
    if [ "$(docker inspect -f '{{.State.Running}}' "$app" 2>/dev/null)" != "true" ]; then
      fail "el contenedor se detuvo antes de responder $2"
    fi
    if [ "$(http_status "$1" "$2")" = "200" ]; then return 0; fi
    sleep 1
  done
  fail "$2 no respondio 200 a tiempo"
}

docker network create "$net" >/dev/null

case "$target" in
  api)
    docker run -d --name "$db" --network "$net" \
      -e POSTGRES_USER=ci -e POSTGRES_PASSWORD=ci -e POSTGRES_DB=ci \
      "$POSTGRES_IMAGE" >/dev/null
    for _ in $(seq 1 30); do
      docker exec "$db" pg_isready -U ci -d ci -h 127.0.0.1 >/dev/null 2>&1 && break
      sleep 1
    done
    docker exec "$db" pg_isready -U ci -d ci -h 127.0.0.1 >/dev/null || fail "postgres no arranco"

    docker run -d --name "$app" --network "$net" \
      -e DATABASE_URL="postgresql://ci:ci@$db:5432/ci" \
      -e WEB_ORIGIN="https://speak.example.com" \
      -e CLIENT_HASH_SECRET="ci-only-fake-secret-0123456789abcdef-not-real" \
      -e APP_REQUESTS_PER_DAY=10 \
      -e RETENTION_ENABLED=false \
      -e LLM_VERIFY_FREE_MODELS=false \
      -e LLM_PROVIDERS=groq \
      -e GROQ_API_KEY=ci-fake-key-never-used \
      -e TRUST_PROXY_HOPS=0 \
      "$image" >/dev/null

    wait_for 3001 /api/health 60
    echo "OK /api/health = 200 (migraciones aplicadas, la API arranco)"
    [ "$(http_status 3001 /api/health/ready)" = "200" ] || fail "/api/health/ready no es 200"
    echo "OK /api/health/ready = 200 (la base responde)"

    [ "$(docker exec "$app" id -u)" != "0" ] || fail "el contenedor corre como root"
    echo "OK usuario no root"
    [ "$(docker exec "$app" cat /proc/1/comm)" = "tini" ] || fail "PID 1 no es tini"
    echo "OK PID 1 = tini"

    start=$(date +%s)
    docker stop -t 30 "$app" >/dev/null
    elapsed=$(( $(date +%s) - start ))
    code="$(docker inspect -f '{{.State.ExitCode}}' "$app")"
    echo "docker stop: salio con codigo $code en ${elapsed}s"
    # 0 = apagado ordenado; 143 = terminado por SIGTERM. 137 (SIGKILL) significa que no drenó a tiempo.
    case "$code" in 0 | 143) ;; *) fail "salida no limpia (codigo $code)" ;; esac
    [ "$elapsed" -lt 30 ] || fail "el apagado tardo ${elapsed}s (>= 30s)"
    echo "OK apagado limpio por SIGTERM"
    ;;

  web)
    docker run -d --name "$app" --network "$net" "$image" >/dev/null
    wait_for 3000 / 60
    echo "OK / = 200"
    csp="$(docker exec "$app" node -e "fetch('http://127.0.0.1:3000/').then(r=>console.log(r.headers.get('content-security-policy')||''))")"
    case "$csp" in
      *"connect-src"*"$expected_origin"*) echo "OK la CSP incluye $expected_origin en connect-src" ;;
      *) fail "la CSP no incluye $expected_origin en connect-src (CSP: ${csp:-vacia})" ;;
    esac
    [ "$(docker exec "$app" id -u)" != "0" ] || fail "el contenedor corre como root"
    echo "OK usuario no root"
    ;;

  *) echo "objetivo desconocido: $target" >&2; exit 2 ;;
esac

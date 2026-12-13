#!/usr/bin/env bash
# Enciende el servidor de desarrollo en la VM de Oracle (proyecto erpgrafico-dev).
# Se ejecuta en la VM, desde la carpeta que Mutagen mantiene al día:
#   cd ~/erpgrafico-dev && scripts/dev-up.sh
# Opciones:
#   --init-only   solo crea .env.dev si falta y termina (la primera vez, o para probarlo)
# Variables: DEV_DOMAIN (dev.imprentapyp.com), DIR (carpeta del proyecto).
# Guía: docs/30-playbooks/remote-dev-server.md §11.
set -euo pipefail

DIR="${DIR:-$HOME/erpgrafico-dev}"
DEV_DOMAIN="${DEV_DOMAIN:-dev.imprentapyp.com}"
TEMPLATE="$DIR/deploy/oracle-dev/env.dev.example"
ENV_FILE="$DIR/.env.dev"
INIT_ONLY=0
[ "${1:-}" = "--init-only" ] && INIT_ONLY=1

cd "$DIR"

if [ ! -f "$ENV_FILE" ]; then
  [ -f "$TEMPLATE" ] || { echo "Falta $TEMPLATE: ¿Mutagen está sincronizando? (mutagen sync list)" >&2; exit 1; }
  umask 077
  python3 - "$TEMPLATE" "$ENV_FILE" "$DEV_DOMAIN" <<'PY'
import secrets, sys
src, dst, domain = sys.argv[1:4]
text = open(src).read()
for marker, value in (
    ("__SECRET_KEY__", secrets.token_urlsafe(50)),
    ("__POSTGRES_PASSWORD__", secrets.token_urlsafe(24)),
    ("__DOMAIN__", domain),
):
    text = text.replace(marker, value)
open(dst, "w").write(text)
PY
  echo "Creado $ENV_FILE (dominio $DEV_DOMAIN, claves nuevas)."
else
  echo "Usando el $ENV_FILE existente."
fi
[ "$INIT_ONLY" = 1 ] && exit 0

avail=$(free -m | awk '/^Mem:/ {print $7}')
if [ "${avail:-0}" -lt 7000 ]; then
  echo "Aviso: solo hay ${avail} MB de memoria disponible; el dev server pide ~7 GB. Si pruebas va justo, revisa scripts/staging-status.sh." >&2
fi

# --env-file: Compose NO lee env_file al sustituir ${VAR} del compose (p. ej. POSTGRES_PASSWORD de la base).
# Sin esto, Postgres nace con la clave por defecto y el backend usa la de .env.dev («password authentication failed»).
COMPOSE=(docker compose -p erpgrafico-dev --env-file "$ENV_FILE" -f docker-compose.yml -f docker-compose.oracle-dev.yml)
# Mutagen crea las carpetas con 0700 y nginx (otro usuario) no puede leer media: daba 403.
mkdir -p "$DIR/backend/media"
chmod 755 "$DIR/backend/media"

"${COMPOSE[@]}" up -d --build

# Comprobar que el backend de verdad arrancó (no basta con que los contenedores estén «Started»).
WAIT_SECONDS="${WAIT_SECONDS:-900}"
POLL_SECONDS="${POLL_SECONDS:-10}"
echo "Esperando a que la API responda (hasta $((WAIT_SECONDS / 60)) min; la primera vez migra la base)..."
elapsed=0
while :; do
  code=$(curl -s -o /dev/null -m 10 -w '%{http_code}' -X POST http://localhost:8081/api/token/ \
    -H 'Content-Type: application/json' -d '{}' 2>/dev/null || true)
  case "$code" in 400|401) break ;; esac
  restarts=$(docker inspect -f '{{.RestartCount}}' erpgrafico-dev-backend-1 2>/dev/null || echo 0)
  if [ "${restarts:-0}" -ge 3 ] || [ "$elapsed" -ge "$WAIT_SECONDS" ]; then
    echo "ERROR: la API no responde (HTTP ${code:-sin respuesta}, reinicios del backend: ${restarts:-?}). Últimas líneas del backend:" >&2
    "${COMPOSE[@]}" logs --tail=40 backend >&2 || true
    exit 1
  fi
  sleep "$POLL_SECONDS"
  elapsed=$((elapsed + POLL_SECONDS))
done
echo "API respondiendo (HTTP $code)."
echo
# Salvaguarda: el dev tiene DEBUG=1 y usuarios de demostración con clave conocida; nunca debe quedar publicado sin Cloudflare Access.
# Desde la VM no hay excepciones por IP: un 200 aquí significa que cualquiera en internet ve la aplicación.
access=$(curl -s -o /dev/null -m 10 -w '%{http_code}' "https://${DEV_DOMAIN}/" 2>/dev/null || true)
case "$access" in
  302|401|403) echo "Acceso público: protegido por Cloudflare Access (HTTP $access)." ;;
  200) printf '\033[31m[AVISO GRAVE]\033[0m https://%s responde 200 SIN Cloudflare Access: cualquiera ve el dev (DEBUG=1, claves de demostración conocidas).\n  Crea la aplicación de Access (docs/30-playbooks/remote-dev-server.md §11) o apaga con scripts/dev-down.sh.\n' "$DEV_DOMAIN" >&2 ;;
  *) echo "Acceso público: https://${DEV_DOMAIN} aún sin publicar o no comprobable (HTTP ${access:-sin respuesta})." ;;
esac
echo
echo "Dev server encendido. La primera vez Next compila cada ruta al abrirla (lento)."
echo "  Por Cloudflare: https://${DEV_DOMAIN}   ·   por Tailscale: http://<ip-tailscale>:8081"
echo "  Datos de demostración (solo la primera vez):"
echo "    docker compose -p erpgrafico-dev --env-file .env.dev exec backend python manage.py setup_demo_data"
echo "  Apagar al terminar: scripts/dev-down.sh"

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

docker compose -p erpgrafico-dev -f docker-compose.yml -f docker-compose.oracle-dev.yml up -d --build
echo
echo "Dev server encendido. La primera vez Next compila cada ruta al abrirla (lento)."
echo "  Por Cloudflare: https://${DEV_DOMAIN}   ·   por Tailscale: http://<ip-tailscale>:8081"
echo "  Datos de demostración (solo la primera vez):"
echo "    docker compose -p erpgrafico-dev exec backend python manage.py setup_demo_data"
echo "  Apagar al terminar: scripts/dev-down.sh"

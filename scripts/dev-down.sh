#!/usr/bin/env bash
# Apaga el servidor de desarrollo de la VM de Oracle para liberar memoria (conserva datos y caché).
#   scripts/dev-down.sh            # stop: contenedores detenidos, volúmenes intactos
#   scripts/dev-down.sh --purge    # down -v: borra también base de datos y caché (pide confirmar)
set -euo pipefail
DIR="${DIR:-$HOME/erpgrafico-dev}"
cd "$DIR"
C=(docker compose -p erpgrafico-dev --env-file .env.dev -f docker-compose.yml -f docker-compose.oracle-dev.yml)
if [ "${1:-}" = "--purge" ]; then
  read -r -p "Esto borra la base de datos y la caché del dev server. Escribe 'borrar' para continuar: " ok
  [ "$ok" = "borrar" ] || { echo "Cancelado."; exit 1; }
  "${C[@]}" down -v
else
  "${C[@]}" stop
fi
free -h | sed -n 1,2p

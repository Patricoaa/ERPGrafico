#!/usr/bin/env bash
# Despliega en la VM de pruebas una versión ya publicada en GHCR.
#   ./scripts/deploy-staging.sh sha-1a2b3c4
# Se ejecuta desde la carpeta del proyecto (~/erp). No construye nada: descarga y reemplaza.
set -euo pipefail

TAG="${1:?Uso: $0 sha-<7 caracteres>   (la etiqueta que publicó el CI)}"
COMPOSE=(docker compose -f docker-compose.prod.yml -p erpgrafico-prod)

# Antes de descargar: cada versión ocupa ~2 GB y sin limpiar el disco se llena. Conserva la que
# corre ahora (vuelta atrás) y la que se va a desplegar. Que falle no impide desplegar.
if [ -f scripts/erp-cleanup.sh ]; then
  echo "→ Liberando disco"
  ERP_DIR="$PWD" bash scripts/erp-cleanup.sh "$TAG" || echo "  aviso: la limpieza falló; se sigue con el despliegue"
fi

# Compose lee ERP_TAG de un `.env` junto al compose (no de .env.prod).
touch .env
chmod 600 .env
if grep -q '^ERP_TAG=' .env; then
  sed -i "s|^ERP_TAG=.*|ERP_TAG=${TAG}|" .env
else
  echo "ERP_TAG=${TAG}" >> .env
fi
grep -q '^ERP_ENV=' .env || echo "ERP_ENV=stg" >> .env

echo "→ Descargando ${TAG}"
"${COMPOSE[@]}" pull backend celery-worker celery-beat frontend

echo "→ Reemplazando contenedores (las migraciones corren al arrancar el backend)"
"${COMPOSE[@]}" up -d --no-build

# nginx resuelve la IP del backend solo al arrancar: sin esto responde 502 tras recrearlo.
echo "→ Reiniciando nginx"
"${COMPOSE[@]}" restart nginx

# La primera vez aplica TODAS las migraciones: en una máquina lenta pasa de 5 minutos.
echo "→ Esperando a la API (hasta 12 min: aplica migraciones)"
for _ in $(seq 1 150); do
  code=$(curl -s -o /dev/null -w '%{http_code}' -X POST http://localhost:8080/api/token/ \
    -H 'Content-Type: application/json' -d '{}' || true)
  # 400/401 = el backend respondió (credenciales vacías); 502/000 = aún no.
  if [ "$code" = "400" ] || [ "$code" = "401" ]; then
    echo "OK: API responde (HTTP ${code}). Versión desplegada: ${TAG}"
    exit 0
  fi
  sleep 5
done
echo "ERROR: la API no respondió. Revisa: ${COMPOSE[*]} logs --tail=50 backend" >&2
exit 1

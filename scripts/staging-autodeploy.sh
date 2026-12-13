#!/usr/bin/env bash
# Despliegue automático por consulta (pull) para la VM de pruebas.
# Lo ejecuta un timer de systemd cada pocos minutos (deploy/systemd/). No abre puertos ni usa
# secretos de GitHub: la VM pregunta a la API pública de GitHub cuál es la última construcción
# exitosa de imágenes en master y, si es distinta de la desplegada, ejecuta deploy-staging.sh.
#
#   scripts/staging-autodeploy.sh            # lo normal (timer)
#   DRY_RUN=1 scripts/staging-autodeploy.sh  # solo dice qué haría
#
# Control manual (en la VM):
#   touch ~/.erp-deploy/pause      # pausa los despliegues automáticos
#   rm ~/.erp-deploy/pause         # los reanuda
#   rm ~/.erp-deploy/failed        # reintenta una versión que había fallado
# Configuración opcional en ~/.erp-deploy.env  (HEALTHCHECK_URL=https://hc-ping.com/<uuid>)
set -euo pipefail

REPO="${REPO:-Patricoaa/ERPGrafico}"
WORKFLOW="${WORKFLOW:-images.yml}"
PROJECT_DIR="${PROJECT_DIR:-$HOME/erp}"
STATE_DIR="${STATE_DIR:-$HOME/.erp-deploy}"
DRY_RUN="${DRY_RUN:-0}"
# Archivos del repo que se actualizan en la VM a la versión que se despliega (no hay git allí).
SYNC_FILES=(docker-compose.prod.yml nginx/nginx.prod-dev.conf scripts/deploy-staging.sh scripts/staging-autodeploy.sh scripts/staging-status.sh scripts/erp-cleanup.sh scripts/erp-shell.sh scripts/install-shell.sh)
SELF=scripts/staging-autodeploy.sh

[ -f "$HOME/.erp-deploy.env" ] && . "$HOME/.erp-deploy.env"
HEALTHCHECK_URL="${HEALTHCHECK_URL:-}"

mkdir -p "$STATE_DIR"
log() { echo "$(date -Is) $*"; }
ping_hc() { [ -n "$HEALTHCHECK_URL" ] && curl -fsS -m 10 --retry 2 "${HEALTHCHECK_URL}${1:-}" >/dev/null 2>&1 || true; }

# Una sola ejecución a la vez (un despliegue puede durar varios minutos).
exec 9>"$STATE_DIR/lock"
flock -n 9 || { log "otra ejecución en curso; salgo"; exit 0; }

if [ -e "$STATE_DIR/pause" ]; then
  log "pausado (existe $STATE_DIR/pause)"; exit 0
fi

# Último run exitoso del workflow en master (API pública, sin credenciales). No se usa el filtro
# `status=success` de la API: su índice va retrasado y puede seguir devolviendo un run viejo
# media hora después de que uno nuevo terminó. Se lista sin filtro y se elige el primero con
# conclusion=success (la lista viene del más reciente al más antiguo).
api="https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/runs?branch=master&per_page=20"
# Si GitHub no responde, o el workflow aún no existe en master (404), no es un fallo de despliegue:
# se avisa en el log y se reintenta en la próxima vuelta del timer.
resp=$(curl -fsS -m 20 -H 'Accept: application/vnd.github+json' "$api") \
  || { log "no pude consultar GitHub (${WORKFLOW}); reintento luego"; exit 0; }
sha=$(printf '%s' "$resp" \
  | python3 -c 'import json,sys; r=[x for x in json.load(sys.stdin).get("workflow_runs",[]) if x.get("conclusion")=="success"]; print(r[0]["head_sha"] if r else "")')
if [ -z "$sha" ]; then
  log "no hay ninguna construcción exitosa de ${WORKFLOW} en master"; exit 0
fi
tag="sha-${sha:0:7}"

current=$(grep -s '^ERP_TAG=' "$PROJECT_DIR/.env" | cut -d= -f2- || true)
failed=$(cat "$STATE_DIR/failed" 2>/dev/null || true)

if [ "$tag" = "$current" ]; then
  log "al día (${tag})"; ping_hc; exit 0
fi
if [ "$tag" = "$failed" ]; then
  log "${tag} ya falló antes; no se reintenta (borra $STATE_DIR/failed para reintentar)"; exit 0
fi
if [ "$DRY_RUN" = "1" ]; then
  log "DRY_RUN: desplegaría ${tag} (actual: ${current:-ninguna})"; exit 0
fi

log "desplegando ${tag} (actual: ${current:-ninguna})"
fail() { echo "$tag" > "$STATE_DIR/failed"; log "FALLÓ el despliegue de ${tag}: $1"; ping_hc /fail; exit 1; }

# Traer de GitHub, a esa versión, los archivos de despliegue (compose, nginx, scripts).
# Se escribe sobre el archivo existente (no se reemplaza) para conservar su inodo: nginx
# monta su configuración como archivo y debe ver el contenido nuevo al reiniciar.
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
for f in "${SYNC_FILES[@]}"; do
  mkdir -p "$tmp/$(dirname "$f")"
  curl -fsS -m 30 "https://raw.githubusercontent.com/${REPO}/${sha}/${f}" -o "$tmp/$f" \
    || fail "no pude descargar ${f}"
done
for f in "${SYNC_FILES[@]}"; do
  mkdir -p "$PROJECT_DIR/$(dirname "$f")"
  if [ "$f" = "$SELF" ]; then
    # Este mismo script se está ejecutando: bash lo lee a trozos, así que no se sobrescribe en el
    # sitio. `install` crea un archivo nuevo y el proceso actual sigue con el viejo.
    install -m 755 "$tmp/$f" "$PROJECT_DIR/$f"
  else
    cat "$tmp/$f" > "$PROJECT_DIR/$f"
  fi
done
chmod +x "$PROJECT_DIR/scripts/deploy-staging.sh" "$PROJECT_DIR/scripts/staging-status.sh" "$PROJECT_DIR/scripts/erp-cleanup.sh"

cd "$PROJECT_DIR"
if bash ./scripts/deploy-staging.sh "$tag"; then
  rm -f "$STATE_DIR/failed"
  log "OK: ${tag} desplegado"
  ping_hc
else
  fail "deploy-staging.sh devolvió error"
fi

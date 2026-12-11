#!/usr/bin/env bash
# Latido de la VM de PRODUCCIÓN hacia Healthchecks.io (el equivalente al ping del autodespliegue de pruebas).
# Cada 5 minutos comprueba que la API responde y que los 7 contenedores están en marcha:
#   todo bien  → ping de éxito           (Healthchecks espera uno cada 5 min; si dejan de llegar, te avisa)
#   algo falla → /fail con el motivo     (te avisa de inmediato)
#   la VM cae, Docker se detiene o el timer muere → no llega nada y Healthchecks te avisa al vencer el margen
#
#   erp-heartbeat.sh            ejecuta una comprobación (lo hace el timer)
#   erp-heartbeat.sh install    instala y activa el timer de systemd (pide sudo)
#
# Configuración: HEALTHCHECK_URL=https://hc-ping.com/<uuid> en ~/.erp-deploy.env (el mismo archivo y variable que usa pruebas).
# No detecta fallos que solo se ven desde fuera (túnel de Cloudflare caído, DNS): para eso, el monitor externo (deploy-oracle-vm.md §15b).
set -uo pipefail

SELF_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DIR="${DIR:-$(dirname "$SELF_DIR")}"
PROJECT="${PROJECT:-erpgrafico-prod}"
SERVICES="${SERVICES:-db redis backend celery-worker celery-beat frontend nginx}"
CHECK_URL="${CHECK_URL:-http://localhost:8080/api/token/}"

[ -f "$HOME/.erp-deploy.env" ] && . "$HOME/.erp-deploy.env"
HEALTHCHECK_URL="${HEALTHCHECK_URL:-}"

ping_hc() { # ping_hc [/fail] [mensaje]
  [ -n "$HEALTHCHECK_URL" ] || return 0
  curl -fsS -m 10 --retry 2 --data-raw "${2:-}" "${HEALTHCHECK_URL%/}${1:-}" >/dev/null 2>&1 || true
}

cmd_install() {
  local unit
  [ -n "$HEALTHCHECK_URL" ] || echo "[aviso] Falta HEALTHCHECK_URL en ~/.erp-deploy.env: el timer queda instalado pero no avisará a nadie." >&2
  for unit in erp-heartbeat.service erp-heartbeat.timer; do
    sed -e "s|^User=.*|User=$(id -un)|" -e "s|/home/ubuntu/erp|${DIR}|g" \
      "$DIR/deploy/systemd/$unit" | sudo tee "/etc/systemd/system/$unit" >/dev/null
  done
  sudo systemctl daemon-reload
  sudo systemctl enable --now erp-heartbeat.timer
  systemctl list-timers erp-heartbeat.timer --no-pager || true
}

cmd_check() {
  local problems=() code running svc
  code=$(curl -s -o /dev/null -w '%{http_code}' -m 10 -X POST "$CHECK_URL" -H 'Content-Type: application/json' -d '{}' || true)
  case "$code" in
    400|401) ;;                                   # el login responde: backend, base y nginx vivos
    *) problems+=("la API no responde como se espera (HTTP ${code:-sin respuesta})") ;;
  esac
  running=$(docker compose -f "$DIR/docker-compose.prod.yml" -p "$PROJECT" ps --services --status running 2>/dev/null || true)
  for svc in $SERVICES; do
    # Sin tubería: con pipefail, `grep -q` que sale antes de que printf termine daba una falsa alarma (SIGPIPE).
    [[ $'\n'"$running"$'\n' == *$'\n'"$svc"$'\n'* ]] || problems+=("contenedor detenido: $svc")
  done

  if [ "${#problems[@]}" -eq 0 ]; then
    ping_hc
  else
    local msg; msg=$(printf '%s; ' "${problems[@]}")
    echo "[$(date -u +%FT%TZ)] FALLO: $msg" >&2
    ping_hc /fail "$msg"
    exit 1
  fi
}

case "${1:-check}" in
  check)   cmd_check ;;
  install) cmd_install ;;
  *)       echo "Uso: $0 [check|install]" >&2; exit 2 ;;
esac

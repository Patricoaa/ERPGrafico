#!/usr/bin/env bash
# Estado del entorno de pruebas en una sola pantalla. Se ejecuta en la VM:
#   ~/erp/scripts/staging-status.sh
# Sale con 0 si todo está en orden y con 1 si hay algún problema (✗); los avisos (!) no cuentan.
# Solo lee: no cambia nada. Guía: docs/30-playbooks/deploy-oracle-vm.md §12.
set -uo pipefail

REPO="${REPO:-Patricoaa/ERPGrafico}"
DIR="${DIR:-$HOME/erp}"
STATE_DIR="${STATE_DIR:-$HOME/.erp-deploy}"
PROJECT="${PROJECT:-erpgrafico-prod}"
COMPOSE=(docker compose -f "$DIR/docker-compose.prod.yml" -p "$PROJECT")
SERVICES="db redis backend celery-worker celery-beat frontend nginx"

problems=0
title() { printf '\n\033[1m%s\033[0m\n' "$*"; }
ok()    { printf '  \033[32m✓\033[0m %s\n' "$*"; }
warn()  { printf '  \033[33m!\033[0m %s\n' "$*"; }
bad()   { printf '  \033[31m✗\033[0m %s\n' "$*"; problems=$((problems + 1)); }
info()  { printf '    %s\n' "$*"; }

[ -f "$HOME/.erp-deploy.env" ] && . "$HOME/.erp-deploy.env"

# ── Versión ────────────────────────────────────────────────────────────────────
title "Versión"
deployed=$(grep -s '^ERP_TAG=' "$DIR/.env" | cut -d= -f2- || true)
env_name=$(grep -s '^ERP_ENV=' "$DIR/.env" | cut -d= -f2- || true)
manual=0; [ "$env_name" = "prod" ] && manual=1   # producción se despliega a mano: sin timer
latest=""
if resp=$(curl -fsS -m 15 -H 'Accept: application/vnd.github+json' \
    "https://api.github.com/repos/${REPO}/actions/workflows/images.yml/runs?branch=master&per_page=20" 2>/dev/null); then
  sha=$(printf '%s' "$resp" | python3 -c 'import json,sys
r=[x for x in json.load(sys.stdin).get("workflow_runs",[]) if x.get("conclusion")=="success"]; print(r[0]["head_sha"][:7] if r else "")' 2>/dev/null || true)
  [ -n "$sha" ] && latest="sha-$sha"
fi
failed=$(cat "$STATE_DIR/failed" 2>/dev/null || true)
info "desplegada: ${deployed:-(ninguna)}    disponible en GitHub: ${latest:-(no pude consultar)}"
if [ -z "$deployed" ]; then
  bad "no hay versión registrada (falta ERP_TAG en $DIR/.env)"
elif [ -z "$latest" ]; then
  warn "no pude consultar GitHub: no sé si hay una versión más nueva"
elif [ "$deployed" = "$latest" ]; then
  ok "al día"
elif [ "$failed" = "$latest" ]; then
  bad "la versión disponible ($latest) falló al desplegarse y no se reintenta; mira el registro y borra ${STATE_DIR}/failed"
else
  if [ "$manual" = 1 ]; then warn "hay una versión más nueva ($latest); despliégala con ./scripts/deploy-prod.sh $latest cuando quieras"
  else warn "hay una versión más nueva ($latest); el timer la tomará en ≤ 5 minutos"; fi
fi

# ── Autodespliegue ─────────────────────────────────────────────────────────────
title "Autodespliegue"
if [ "$manual" = 1 ]; then
  ok "producción: despliegue manual (./scripts/deploy-prod.sh sha-<7>); sin timer, a propósito"
elif [ "$(systemctl is-active erp-autodeploy.timer 2>/dev/null)" = "active" ]; then
  ok "timer activo"
  next=$(systemctl list-timers erp-autodeploy.timer --no-pager --no-legend 2>/dev/null | head -1 | awk '{print $1, $2, $3, "(en", $4, $5")"}')
  [ -n "$next" ] && info "próxima revisión: $next"
else
  bad "el timer erp-autodeploy no está activo (sudo systemctl enable --now erp-autodeploy.timer)"
fi
[ -e "$STATE_DIR/pause" ] && warn "pausado (existe $STATE_DIR/pause): no se despliega nada hasta borrarlo"
[ -n "$failed" ] && [ "$failed" != "$latest" ] && warn "hubo una versión fallida anterior: $failed"
last=""; [ "$manual" = 1 ] || last=$(journalctl -u erp-autodeploy.service -n 3 --no-pager -o cat 2>/dev/null || true)
if [ -n "$last" ]; then
  info "últimas líneas del registro:"
  printf '%s\n' "$last" | sed 's/^/      /'
fi

# ── Contenedores ───────────────────────────────────────────────────────────────
title "Contenedores"
if ! docker info >/dev/null 2>&1; then
  bad "sin acceso a Docker (¿falta el grupo docker? cierra la sesión SSH y vuelve a entrar)"
else
  states=$("${COMPOSE[@]}" ps --format '{{.Service}} {{.State}} {{.Health}}' 2>/dev/null || true)
  for svc in $SERVICES; do
    line=$(printf '%s\n' "$states" | awk -v s="$svc" '$1 == s {print; exit}')
    state=$(printf '%s' "$line" | awk '{print $2}')
    health=$(printf '%s' "$line" | awk '{print $3}')
    if [ "$state" = "running" ] && { [ -z "$health" ] || [ "$health" = "healthy" ]; }; then
      ok "$svc"
    elif [ -z "$line" ]; then
      bad "$svc no existe en el proyecto $PROJECT"
    else
      bad "$svc: ${state:-?} ${health}"
    fi
  done
fi

# ── API ────────────────────────────────────────────────────────────────────────
title "API"
code=$(curl -s -o /dev/null -m 15 -w '%{http_code}' -X POST http://localhost:8080/api/token/ \
  -H 'Content-Type: application/json' -d '{}' 2>/dev/null || true)
case "$code" in
  400|401) ok "responde (HTTP $code con datos vacíos: es lo esperado)" ;;
  502|503) bad "HTTP $code: nginx no alcanza al backend (reinicia nginx o espera a que termine de migrar)" ;;
  *)       bad "no responde como se esperaba (HTTP ${code:-sin respuesta})" ;;
esac

# ── Túnel de Cloudflare ────────────────────────────────────────────────────────
title "Túnel de Cloudflare"
tstate=$(docker inspect -f '{{.State.Status}}' cloudflared 2>/dev/null || true)
if [ "$tstate" = "running" ]; then
  conns=$(docker logs --tail 300 cloudflared 2>&1 | grep -c 'Registered tunnel connection' || true)
  if [ "${conns:-0}" -gt 0 ]; then ok "conector en marcha ($conns conexiones registradas en el registro reciente)"
  else warn "conector en marcha, pero sin conexiones registradas en el registro reciente: confirma que el panel lo muestre Healthy"; fi
elif [ -z "$tstate" ]; then
  bad "no existe el contenedor cloudflared"
else
  bad "cloudflared está '$tstate' (revisa 'docker logs cloudflared')"
fi

# ── Recursos ───────────────────────────────────────────────────────────────────
title "Recursos"
read -r total avail < <(free -m | awk '/^Mem:/ {print $2, $7}')
swap_used=$(free -m | awk '/^Swap:/ {print $3}')
info "memoria: ${avail:-?} MB disponibles de ${total:-?} MB; swap en uso: ${swap_used:-0} MB"
if [ "${avail:-9999}" -lt 300 ]; then bad "memoria disponible muy baja (< 300 MB)"
elif [ "${avail:-9999}" -lt 600 ]; then warn "memoria disponible baja (< 600 MB)"
else ok "memoria suficiente"; fi
disk=$(df -P / | awk 'NR==2 {gsub("%","",$5); print $5}')
if [ "${disk:-0}" -ge 90 ]; then bad "disco al ${disk}%"
elif [ "${disk:-0}" -ge 75 ]; then warn "disco al ${disk}%"
else ok "disco al ${disk:-?}%"; fi

# ── Respaldos ──────────────────────────────────────────────────────────────────
if [ -f "$DIR/.env.backup" ] && [ -x "$DIR/scripts/erp-backup.sh" ] && command -v restic >/dev/null; then
  title "Respaldos"
  if out=$("$DIR/scripts/erp-backup.sh" status --brief 2>&1); then ok "$(printf '%s' "$out" | sed 's/\x1b\[[0-9;]*m//g; s/^ *[✓✗] *//' | tail -n 1)"
  else bad "$(printf '%s' "$out" | sed 's/\x1b\[[0-9;]*m//g; s/^ *[✓✗] *//' | tail -n 1)"; fi
elif [ "$manual" = 1 ]; then
  title "Respaldos"
  warn "sin respaldos configurados: $DIR/scripts/erp-backup.sh install (docs/30-playbooks/backup-and-restore-postgres.md)"
fi

# ── Avisos ─────────────────────────────────────────────────────────────────────
title "Avisos externos"
if [ "$manual" = 1 ]; then
  # Producción no tiene timer de despliegue: su latido es erp-heartbeat.timer.
  if [ -n "${HEALTHCHECK_URL:-}" ] && systemctl is-active --quiet erp-heartbeat.timer 2>/dev/null; then
    ok "latido a Healthchecks.io cada 5 min (erp-heartbeat.timer): te avisa si la API o un contenedor fallan, o si la VM deja de responder"
  else
    warn "sin latido: configura HEALTHCHECK_URL en ~/.erp-deploy.env y ejecuta ~/erp/scripts/erp-heartbeat.sh install (deploy-oracle-vm.md §12)"
  fi
elif [ -n "${HEALTHCHECK_URL:-}" ]; then
  ok "Healthchecks.io configurado: te avisará por correo si falla un despliegue o la VM deja de responder"
else
  warn "sin aviso externo: si un despliegue falla, solo lo verás aquí (activar: deploy-oracle-vm.md §12)"
fi

title "Resumen"
if [ "$problems" -eq 0 ]; then
  ok "todo en orden"
  exit 0
fi
bad "$problems problema(s)"
exit 1

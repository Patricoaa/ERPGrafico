#!/usr/bin/env bash
# Respaldos de la VM (pruebas o producción): pg_dump + archivos de configuración → restic cifrado en R2.
# Guía: docs/30-playbooks/backup-and-restore-postgres.md
#
#   erp-backup.sh install [--drill-only]   paquetes, plantilla .env.backup y timer (no lo activa)
#   erp-backup.sh init                     crea el repositorio restic, activa el timer y hace el primer respaldo
#   erp-backup.sh run                      respalda ahora (lo mismo que hace el timer)
#   erp-backup.sh status [--brief]         antigüedad del último respaldo y estado del timer (sale 1 si algo falla)
#   erp-backup.sh list                     respaldos en el repositorio y volcados locales
#   erp-backup.sh restore [id] [--file F]  RESTAURA la base de ESTA VM desde un respaldo (destructivo, pide confirmación)
#   erp-backup.sh restore-secrets          recupera .env y .env.prod de un respaldo si faltan (VM nueva)
#   erp-backup.sh drill [id] [--keep]      prueba de restauración en un Postgres temporal; no toca nada real
#
# Configuración: $ERP_DIR/.env.backup (permisos 600; ver deploy/backup/env.backup.example).
set -euo pipefail

SELF_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ERP_DIR="${ERP_DIR:-$(dirname "$SELF_DIR")}"
ENV_FILE="${BACKUP_ENV_FILE:-$ERP_DIR/.env.backup}"
BACKUP_DIR="${BACKUP_DIR:-$ERP_DIR/backups}"
HEALTH_URL="${HEALTH_URL:-http://localhost:8080/api/token/}"
APP_SERVICES=(backend celery-worker celery-beat frontend)
tmp=""; name=""; DRILL_KEEP=0   # globales: los trap EXIT las leen fuera de la función

log()  { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
info() { printf '    %s\n' "$*"; }
warn() { printf '\033[33m[aviso]\033[0m %s\n' "$*" >&2; }
die()  { printf '\033[31m[error]\033[0m %s\n' "$*" >&2; exit 1; }

dc() { (cd "$ERP_DIR" && docker compose -f docker-compose.prod.yml -p erpgrafico-prod "$@"); }

erp_env() { local e; e=$(grep -m1 '^ERP_ENV=' "$ERP_DIR/.env" 2>/dev/null | cut -d= -f2) || true; echo "${e:-stg}"; }

load_env() {
  [ -f "$ENV_FILE" ] || die "Falta $ENV_FILE. Ejecuta: $0 install"
  set -a; . "$ENV_FILE"; set +a
  : "${RESTIC_REPOSITORY:?Falta RESTIC_REPOSITORY en $ENV_FILE}"
  case "$RESTIC_REPOSITORY" in s3:*) export AWS_DEFAULT_REGION="${AWS_DEFAULT_REGION:-auto}" ;; esac
  # Para probar desde OTRA máquina (la VM de pruebas leyendo los respaldos de producción): BACKUP_TAG=erp-prod.
  TAG="${BACKUP_TAG:-erp-$(erp_env)}"
  RESTIC_HOST="${RESTIC_HOST:-$TAG}"
  SOURCE_BACKUP_DIR="${SOURCE_BACKUP_DIR:-$BACKUP_DIR}"   # ruta de la carpeta de volcados dentro de la instantánea
  KEEP_DAILY="${KEEP_DAILY:-7}"; KEEP_WEEKLY="${KEEP_WEEKLY:-4}"; KEEP_MONTHLY="${KEEP_MONTHLY:-12}"; KEEP_LOCAL="${KEEP_LOCAL:-3}"
  MAX_AGE_HOURS="${MAX_AGE_HOURS:-30}"
}

need_password() {
  if [ -z "${RESTIC_PASSWORD:-}" ] && [ -z "${RESTIC_PASSWORD_FILE:-}" ]; then
    [ -t 0 ] || die "Falta RESTIC_PASSWORD (en $ENV_FILE o en el entorno)"
    read -rs -p "Contraseña del repositorio restic (de tu gestor de contraseñas): " RESTIC_PASSWORD; echo
    export RESTIC_PASSWORD
  fi
}
need_restic() { command -v restic >/dev/null || die "restic no está instalado: $0 install"; }

# Aviso a Healthchecks: mejor esfuerzo, nunca rompe el respaldo.
ping_hc() { # ping_hc <url> [/start|/fail]
  [ -n "${1:-}" ] || return 0
  curl -fsS -m 10 --retry 3 -o /dev/null "${1%/}${2:-}" 2>/dev/null || warn "no pude avisar a Healthchecks (${2:-ok})"
}

# ── Base de datos ──────────────────────────────────────────────────────────────
dump_db() { # dump_db <destino>: volcado en formato custom, verificado
  local out="$1" size
  dc exec -T db sh -c 'pg_dump -U "${POSTGRES_USER:-postgres}" -Fc --no-owner --no-acl "${POSTGRES_DB:-erpgrafico}"' > "$out.tmp" \
    || { rm -f "$out.tmp"; die "pg_dump falló"; }
  size=$(stat -c%s "$out.tmp")
  [ "$size" -gt 1024 ] || { rm -f "$out.tmp"; die "El volcado pesa $size bytes: sospechosamente pequeño, se descarta"; }
  dc exec -T db pg_restore --list < "$out.tmp" >/dev/null || { rm -f "$out.tmp"; die "El volcado no se puede leer (pg_restore --list falló)"; }
  mv "$out.tmp" "$out"
  info "Volcado listo: $(basename "$out") ($(numfmt --to=iec "$size"))"
}

# ── run ────────────────────────────────────────────────────────────────────────
cmd_run() {
  need_restic; load_env; need_password
  mkdir -p "$BACKUP_DIR"
  exec 9>"$BACKUP_DIR/.lock"; flock -n 9 || die "Ya hay un respaldo en curso"
  ping_hc "${HEALTHCHECKS_BACKUP_PING_URL:-}" /start
  trap 'ping_hc "${HEALTHCHECKS_BACKUP_PING_URL:-}" /fail' EXIT
  local ts f; ts=$(date -u +%Y%m%dT%H%M%SZ)

  log "Volcado de la base"
  dump_db "$BACKUP_DIR/erpgrafico-$ts.dump"

  log "Instantánea cifrada en el repositorio"
  local paths=("$BACKUP_DIR")
  for f in .env .env.prod; do [ -f "$ERP_DIR/$f" ] && paths+=("$ERP_DIR/$f"); done
  restic backup --tag "$TAG" --host "$RESTIC_HOST" --exclude-caches --exclude "$BACKUP_DIR/.lock" "${paths[@]}"

  log "Retención: ${KEEP_DAILY} diarios, ${KEEP_WEEKLY} semanales, ${KEEP_MONTHLY} mensuales"
  restic forget --tag "$TAG" --host "$RESTIC_HOST" --group-by host,tags \
    --keep-daily "$KEEP_DAILY" --keep-weekly "$KEEP_WEEKLY" --keep-monthly "$KEEP_MONTHLY" --prune

  log "Integridad del repositorio"
  restic check --read-data-subset="${CHECK_SUBSET:-2%}"

  # Volcados locales: solo los últimos N (el resto vive en el repositorio).
  ls -1t "$BACKUP_DIR"/erpgrafico-*.dump 2>/dev/null | tail -n "+$((KEEP_LOCAL + 1))" | xargs -r rm -f
  trap - EXIT
  ping_hc "${HEALTHCHECKS_BACKUP_PING_URL:-}"
  log "Respaldo OK"
}

# ── status / list ──────────────────────────────────────────────────────────────
latest_snapshot_age() { # imprime "<id> <horas>" del último respaldo (vacío si no hay)
  restic snapshots --tag "$TAG" --host "$RESTIC_HOST" --latest 1 --json 2>/dev/null | python3 -c '
import json, sys
from datetime import datetime, timezone
try:
    snaps = json.load(sys.stdin)
except ValueError:
    snaps = []
if snaps:
    s = max(snaps, key=lambda x: x["time"])
    t = datetime.fromisoformat(s["time"])
    print(s["short_id"], round((datetime.now(timezone.utc) - t).total_seconds() / 3600, 1))
'
}

cmd_status() {
  need_restic; load_env; need_password
  local brief=0 line id age; [ "${1:-}" = "--brief" ] && brief=1
  line=$(latest_snapshot_age || true)
  if [ -z "$line" ]; then
    printf '  \033[31m✗\033[0m sin respaldos en el repositorio (¿falta `%s init`?)\n' "$0"; exit 1
  fi
  id=${line% *}; age=${line#* }
  if awk "BEGIN{exit !($age > $MAX_AGE_HOURS)}"; then
    printf '  \033[31m✗\033[0m último respaldo hace %s h (instantánea %s): supera el límite de %s h\n' "$age" "$id" "$MAX_AGE_HOURS"; exit 1
  fi
  printf '  \033[32m✓\033[0m último respaldo hace %s h (instantánea %s)\n' "$age" "$id"
  [ "$brief" = 1 ] && return 0
  restic snapshots --tag "$TAG" --host "$RESTIC_HOST" --compact | tail -n 8
  restic stats --mode raw-data 2>/dev/null | grep -i "total size" || true
  systemctl list-timers erp-backup.timer --no-pager 2>/dev/null | head -n 3 || true
}

cmd_list() {
  need_restic; load_env; need_password
  log "Instantáneas en el repositorio"; restic snapshots --compact
  log "Volcados locales en $BACKUP_DIR"; ls -lh "$BACKUP_DIR"/*.dump 2>/dev/null || info "(ninguno)"
}

# ── restauración ───────────────────────────────────────────────────────────────
fetch_dump() { # fetch_dump <id|latest> <carpeta> → imprime la ruta del volcado elegido
  local id="$1" target="$2" f
  # «instantánea:carpeta» restaura el contenido de esa carpeta directamente en el destino.
  if [ "$id" = latest ]; then
    restic restore "latest:$SOURCE_BACKUP_DIR" --tag "$TAG" --host "$RESTIC_HOST" --target "$target" >&2 </dev/null
  else
    restic restore "$id:$SOURCE_BACKUP_DIR" --target "$target" >&2 </dev/null
  fi
  f=$(ls -1 "$target"/erpgrafico-*.dump 2>/dev/null | sort | tail -n 1) || true
  [ -n "$f" ] || die "La instantánea no contiene ningún volcado erpgrafico-*.dump"
  echo "$f"
}

wait_api() {
  local i code
  for i in $(seq 1 60); do
    code=$(curl -s -o /dev/null -w '%{http_code}' -m 5 -X POST "$HEALTH_URL" -H 'Content-Type: application/json' -d '{}' || true)
    case "$code" in 400|401) return 0 ;; esac
    sleep "${WAIT_SLEEP:-3}"
  done
  return 1
}

cmd_restore() {
  need_restic; load_env; need_password
  local id=latest file="" answer
  while [ $# -gt 0 ]; do case "$1" in --file) file="${2:?falta ruta}"; shift 2 ;; *) id="$1"; shift ;; esac; done
  tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
  mkdir -p "$BACKUP_DIR"

  if [ -z "$file" ]; then
    log "Buscando el volcado en la instantánea ($id)"
    file=$(fetch_dump "$id" "$tmp")
  fi
  [ -f "$file" ] || die "No existe $file"
  dc exec -T db pg_restore --list < "$file" >/dev/null || die "El volcado no es legible: no se toca nada"

  cat <<MSG

  Vas a REEMPLAZAR la base de datos de esta VM ($(erp_env)) por:
      $(basename "$file")
  Todo lo escrito después de ese volcado se pierde. Antes se hace un volcado de seguridad
  de lo que hay hoy en $BACKUP_DIR/pre-restore-*.dump.
MSG
  read -r -p "  Para continuar escribe RESTAURAR: " answer || true
  [ "$answer" = "RESTAURAR" ] || { echo "Cancelado: no se cambió nada."; return 1; }

  log "Volcado de seguridad de la base actual"
  dump_db "$BACKUP_DIR/pre-restore-$(date -u +%Y%m%dT%H%M%SZ).dump"
  log "Deteniendo la aplicación"
  dc stop "${APP_SERVICES[@]}"
  log "Restaurando"
  dc exec -T db sh -c 'psql -U "${POSTGRES_USER:-postgres}" -d postgres -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS \"${POSTGRES_DB:-erpgrafico}\" WITH (FORCE)" -c "CREATE DATABASE \"${POSTGRES_DB:-erpgrafico}\""'
  dc exec -T db sh -c 'pg_restore -U "${POSTGRES_USER:-postgres}" -d "${POSTGRES_DB:-erpgrafico}" --no-owner --no-acl' < "$file"
  log "Levantando la aplicación y aplicando migraciones pendientes"
  dc up -d "${APP_SERVICES[@]}"
  dc exec -T backend python manage.py migrate --noinput || warn "migrate falló: revisa los registros del backend"
  dc restart nginx
  if wait_api; then log "Restauración completa: la API responde"; else die "La API no responde tras restaurar: revisa erp-logs"; fi
}

cmd_restore_secrets() {
  need_restic; load_env; need_password
  local f got=0; tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
  restic restore "latest:${SOURCE_ERP_DIR:-$ERP_DIR}" --tag "$TAG" --host "$RESTIC_HOST" --target "$tmp" --include /.env --include /.env.prod >&2 </dev/null
  for f in .env .env.prod; do
    [ -f "$tmp/$f" ] || continue
    if [ -e "$ERP_DIR/$f" ]; then warn "$f ya existe: no se sobrescribe (bórralo a mano si de verdad quieres reemplazarlo)"; continue; fi
    install -m 600 "$tmp/$f" "$ERP_DIR/$f"; info "Recuperado $ERP_DIR/$f"; got=1
  done
  [ "$got" = 1 ] || warn "No se recuperó nada"
}

# ── prueba de restauración (no toca nada real) ─────────────────────────────────
cmd_drill() {
  need_restic; load_env; need_password
  command -v docker >/dev/null || die "Se necesita docker para la prueba"
  local id=latest keep=0 image file t=0 ok=1 line
  while [ $# -gt 0 ]; do case "$1" in --keep) keep=1; shift ;; *) id="$1"; shift ;; esac; done
  tmp=$(mktemp -d); name="erp-drill-$$"; DRILL_KEEP=$keep
  image=$(grep -m1 -E '^\s*image:\s*postgres' "$ERP_DIR/docker-compose.prod.yml" 2>/dev/null | awk '{print $2}') || true
  image="${image:-postgres:16-alpine}"
  trap 'rm -rf "$tmp"; [ "$DRILL_KEEP" = 1 ] || docker rm -f "$name" >/dev/null 2>&1 || true' EXIT

  log "Prueba de restauración (instantánea: $id)"
  line=$(latest_snapshot_age || true); [ -z "$line" ] || info "Último respaldo: ${line% *}, hace ${line#* } h"
  file=$(fetch_dump "$id" "$tmp"); info "Volcado: $(basename "$file") ($(numfmt --to=iec "$(stat -c%s "$file")"))"

  log "Postgres temporal ($image)"
  docker run -d --rm --name "$name" -e POSTGRES_PASSWORD=drill "$image" >/dev/null
  until docker exec "$name" pg_isready -U postgres >/dev/null 2>&1; do
    t=$((t + 1)); [ "$t" -lt 60 ] || die "El Postgres temporal no arrancó"; sleep 1
  done
  docker exec "$name" createdb -U postgres drill
  if ! docker exec -i "$name" pg_restore -U postgres -d drill --no-owner --no-acl < "$file"; then
    warn "pg_restore reportó errores"; ok=0
  fi

  log "Comprobaciones"
  q() { docker exec "$name" psql -U postgres -d drill -tAc "$1" 2>/dev/null | tr -d '[:space:]' || true; }
  local tables migrations tbl n
  tables=$(q "SELECT count(*) FROM information_schema.tables WHERE table_schema='public'")
  migrations=$(q "SELECT count(*) FROM django_migrations")
  info "tablas: ${tables:-?}   migraciones aplicadas: ${migrations:-?}"
  [ "${tables:-0}" -gt 10 ] 2>/dev/null || { warn "muy pocas tablas"; ok=0; }
  [ "${migrations:-0}" -gt 0 ] 2>/dev/null || { warn "django_migrations vacía"; ok=0; }
  for tbl in sales_saleorder billing_invoice accounting_journalentry treasury_treasurymovement core_user; do
    n=$(q "SELECT count(*) FROM $tbl"); [ -z "$n" ] || info "$(printf '%-34s' "$tbl") $n filas"
  done
  [ "$keep" = 1 ] && info "Contenedor conservado: docker exec -it $name psql -U postgres drill   (bórralo con: docker rm -f $name)"

  if [ "$ok" = 1 ]; then
    ping_hc "${HEALTHCHECKS_DRILL_PING_URL:-}"
    log "PRUEBA OK: el respaldo se restaura y la base tiene datos"
  else
    ping_hc "${HEALTHCHECKS_DRILL_PING_URL:-}" /fail
    die "PRUEBA FALLIDA: este respaldo NO es confiable"
  fi
}

# ── install / init ─────────────────────────────────────────────────────────────
cmd_install() {
  local drill_only=0; [ "${1:-}" = "--drill-only" ] && drill_only=1
  log "restic"
  command -v restic >/dev/null || { sudo apt-get update -qq && sudo apt-get install -y restic; }
  info "$(restic version)"
  if [ ! -f "$ENV_FILE" ]; then
    install -m 600 "$ERP_DIR/deploy/backup/env.backup.example" "$ENV_FILE"; info "Creado $ENV_FILE (complétalo)"
  else info "$ENV_FILE ya existe: no se toca"; fi
  mkdir -p "$BACKUP_DIR" "$ERP_DIR/restore"
  if [ "$drill_only" = 0 ]; then
    log "Timer de systemd (queda instalado, sin activar)"
    local unit
    for unit in erp-backup.service erp-backup.timer; do
      sed -e "s|^User=.*|User=$(id -un)|" -e "s|/home/ubuntu/erp|${ERP_DIR}|g" \
        "$ERP_DIR/deploy/systemd/$unit" | sudo tee "/etc/systemd/system/$unit" >/dev/null
    done
    sudo systemctl daemon-reload
  fi
  printf '\nSiguiente:\n  1. Edita %s (repositorio R2, claves y contraseña del repositorio).\n' "$ENV_FILE"
  if [ "$drill_only" = 1 ]; then printf '  2. %s drill     # prueba de restauración\n' "$0"
  else printf '  2. %s init      # crea el repositorio, activa el timer y hace el primer respaldo\n' "$0"; fi
}

cmd_init() {
  need_restic; load_env; need_password
  if restic cat config >/dev/null 2>&1; then info "El repositorio ya existe"; else log "Creando el repositorio"; restic init; fi
  sudo systemctl enable --now erp-backup.timer
  cmd_run
  systemctl list-timers erp-backup.timer --no-pager || true
}

case "${1:-}" in
  run)             shift; cmd_run "$@" ;;
  status)          shift; cmd_status "$@" ;;
  list)            shift; cmd_list "$@" ;;
  restore)         shift; cmd_restore "$@" ;;
  restore-secrets) shift; cmd_restore_secrets "$@" ;;
  drill)           shift; cmd_drill "$@" ;;
  install)         shift; cmd_install "$@" ;;
  init)            shift; cmd_init "$@" ;;
  -h|--help|help)  sed -n '2,15p' "$0" | sed 's/^# \{0,1\}//' ;;
  "")              sed -n '2,15p' "$0" | sed 's/^# \{0,1\}//'; exit 1 ;;
  *)               die "Comando desconocido: $1 (ejecuta $0 --help)" ;;
esac

# Atajos de la VM (pruebas o producción). Se carga desde ~/.bashrc (scripts/install-shell.sh); no se ejecuta.
# Escribe `erp` para ver la lista. Todos se ejecutan desde cualquier carpeta.
#
# Es un archivo para `source`: no cambia opciones del shell (`set -e` rompería tu sesión) y solo define
# funciones con prefijo `erp`.

ERP_DIR="${ERP_DIR:-$HOME/erp}"

_erp_env() { grep -m1 '^ERP_ENV=' "$ERP_DIR/.env" 2>/dev/null | cut -d= -f2; }
_erp_dc() { (cd "$ERP_DIR" && docker compose -f docker-compose.prod.yml -p erpgrafico-prod "$@"); }

erp() {
  local env tag
  env=$(_erp_env); env=${env:-stg}
  tag=$(grep -m1 '^ERP_TAG=' "$ERP_DIR/.env" 2>/dev/null | cut -d= -f2)
  printf '\n\033[1mERPGrafico · %s\033[0m   versión desplegada: %s\n\n' \
    "$([ "$env" = prod ] && echo PRODUCCIÓN || echo PRUEBAS)" "${tag:-?}"
  cat <<'HELP'
  Estado
    erp-status             estado completo en una pantalla (versión, contenedores, API, túnel, memoria, disco)
    erp-ps                 contenedores y su salud
    erp-stats              uso de CPU y memoria por contenedor
    erp-logs [servicio]    registros en vivo (backend por defecto; Ctrl+C para salir)
    erp-errors [servicio]  solo líneas con error/traceback de la última hora

  Operar
    erp-manage <comando>   manage.py de Django  (ej.: erp-manage createsuperuser, erp-manage showmigrations)
    erp-shell              consola de Python de Django
    erp-psql               consola SQL de la base de datos
    erp-restart <svc>      reinicia un servicio (ej.: erp-restart nginx tras recrear el backend)
    erp-tunnel-logs        registros del túnel de Cloudflare

  Desplegar
HELP
  if [ "$env" = prod ]; then
    echo "    erp-deploy sha-<7>     sube una versión (muestra qué cambia y pide confirmación)"
    echo "    erp-rollback           muestra el comando para volver a la versión anterior"
  else
    echo "    erp-deploy sha-<7>     fuerza una versión ahora (el timer ya despliega solo cada 5 min)"
    echo "    erp-timer              próxima ejecución del autodespliegue y su registro"
  fi
  cat <<'HELP'

  Respaldos (cifrados, en R2)
    erp-backup-status      último respaldo y estado del timer
    erp-backups            instantáneas en el repositorio y volcados locales
    erp-backup             respalda ahora
    erp-restore-drill      prueba de restauración en una base temporal (no toca nada real)
    erp-restore [id]       RESTAURA la base de esta VM desde un respaldo (pide confirmación escrita)
    erp-backup-ui          cómo abrir la interfaz web (Backrest) por túnel SSH

  Mantenimiento
    erp-disk               qué ocupa espacio (Docker y carpeta del proyecto)
    erp-cleanup            borra imágenes antiguas del ERP y caché de construcción (pide confirmación)

  Dónde está todo: carpeta ~/erp · guía: docs/30-playbooks/deploy-oracle-vm.md (§12-§14)
HELP
  echo
}

erp-status()      { "$ERP_DIR/scripts/staging-status.sh" "$@"; }
erp-ps()          { _erp_dc ps; }
erp-stats()       { docker stats --no-stream --format 'table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.MemPerc}}'; }
erp-logs()        { _erp_dc logs -f --tail=100 "${1:-backend}"; }
erp-errors()      { _erp_dc logs --since 1h "${1:-backend}" 2>&1 | grep -Ei 'error|exception|traceback|critical' | tail -n 60; }
erp-manage()      { _erp_dc exec backend python manage.py "$@"; }
erp-shell()       { _erp_dc exec backend python manage.py shell; }
erp-psql()        { _erp_dc exec db sh -c 'psql -U "${POSTGRES_USER:-postgres}" "${POSTGRES_DB:-erpgrafico}"'; }
erp-restart()     { [ -n "${1:-}" ] || { echo "uso: erp-restart <servicio>   (backend, frontend, nginx, celery-worker…)"; return 1; }; _erp_dc restart "$1"; }
erp-tunnel-logs() { docker logs --tail 40 -f cloudflared; }
erp-timer()       { systemctl list-timers erp-autodeploy.timer --no-pager; journalctl -u erp-autodeploy.service -n 20 --no-pager; }
erp-backup()         { "$ERP_DIR/scripts/erp-backup.sh" run "$@"; }
erp-backups()        { "$ERP_DIR/scripts/erp-backup.sh" list "$@"; }
erp-backup-status()  { "$ERP_DIR/scripts/erp-backup.sh" status "$@"; }
erp-restore()        { "$ERP_DIR/scripts/erp-backup.sh" restore "$@"; }
erp-restore-drill()  { "$ERP_DIR/scripts/erp-backup.sh" drill "$@"; }
erp-backup-ui() {
  echo "Interfaz web de respaldos (Backrest). Ya debe estar levantada: cd ~/erp/deploy/backrest && docker compose up -d"
  echo "Desde TU PC abre un túnel y luego entra a http://localhost:9898 :"
  echo "    ssh -L 9898:127.0.0.1:9898 $(id -un)@$(hostname)    # o el alias de esta VM, por ejemplo oracle-prod"
}
erp-disk()        { df -h / | tail -n 2; echo; docker system df; echo; du -sh "$ERP_DIR" 2>/dev/null; }
erp-cleanup()     {
  echo "Borra las imágenes antiguas del ERP y la caché de construcción (conserva la versión desplegada; no toca datos)."
  read -r -p "¿Continuar? [s/N] " r; [ "$r" = s ] || [ "$r" = S ] || { echo cancelado; return 0; }
  ERP_DIR="$ERP_DIR" bash "$ERP_DIR/scripts/erp-cleanup.sh" "$@"
}
erp-deploy() {
  [ -n "${1:-}" ] || { echo "uso: erp-deploy sha-<7>"; return 1; }
  if [ "$(_erp_env)" = prod ]; then (cd "$ERP_DIR" && ./scripts/deploy-prod.sh "$@")
  else (cd "$ERP_DIR" && ./scripts/deploy-staging.sh "$@"); fi
}
erp-rollback() {
  local tag; tag=$(grep -m1 '^ERP_TAG=' "$ERP_DIR/.env" 2>/dev/null | cut -d= -f2)
  echo "Versión actual: ${tag:-?}. Para volver a otra, usa erp-deploy sha-<anterior> (la versión anterior la imprimió el último despliegue)."
  echo "Pasos y riesgos de migraciones: docs/30-playbooks/release-to-production.md"
}

# Al entrar por SSH (shell interactivo): una línea con la pista, no la lista completa.
case $- in
  *i*) [ -z "${ERP_SHELL_QUIET:-}" ] && [ -f "$ERP_DIR/.env" ] &&
       printf '\033[1mERPGrafico (%s)\033[0m · escribe \033[1merp\033[0m para ver los comandos útiles\n' \
         "$([ "$(_erp_env)" = prod ] && echo producción || echo pruebas)" ;;
esac

#!/usr/bin/env bash
# Prepara una VM Ubuntu nueva (Oracle ARM u otra) para ejecutar el stack (pruebas o producción) con
# imágenes ya construidas por GitHub. Pruebas queda desplegando sola; producción se despliega a mano
# con scripts/deploy-prod.sh. Guía completa:
#   docs/30-playbooks/deploy-oracle-vm.md
#
# Uso (en la VM, como usuario normal con sudo):
#   curl -fsSL https://raw.githubusercontent.com/Patricoaa/ERPGrafico/master/scripts/bootstrap-vm.sh -o bootstrap-vm.sh
#   less bootstrap-vm.sh                       # léelo antes de ejecutarlo: instala paquetes como root
#   bash bootstrap-vm.sh --env stg --domain stg.tudominio.cl --demo
#   bash bootstrap-vm.sh --env prod --domain erp.tudominio.cl      # producción: sin demo ni timer
#
# Es idempotente: se puede repetir. Nunca sobrescribe un .env.prod existente ni un túnel que corre.
#
# Pasos (en este orden): base docker swap tailscale firewall files env deploy demo tunnel timer
#   --skip a,b     omite pasos        --dry-run   muestra qué haría sin cambiar nada
#   --demo         siembra datos de demostración (usuarios con clave 111111: solo pruebas; no con --env prod)
#   --tailscale-up ejecuta `tailscale up --ssh` (pide abrir un enlace en el navegador)
#   --ufw          activa el firewall dejando entrar solo por Tailscale (paso `firewall`)
#   --ref X        rama o commit de los archivos de despliegue (por defecto el último build verde)
#   --tag sha-X    versión a desplegar (por defecto sha-<7> del --ref)
#   --dir D        carpeta del proyecto (por defecto ~/erp)
#   --swap-gb N    tamaño del swap (por defecto 4)
set -euo pipefail

REPO="${REPO:-Patricoaa/ERPGrafico}"
ENV_NAME=""
DOMAIN=""
DIR="$HOME/erp"
REF=""
TAG=""
SWAP_GB=4
SKIP=","
DRY=0
DEMO=0
UFW=0
TS_UP=0
RUN_USER="$(id -un)"

STEPS="base docker swap tailscale firewall files env deploy demo tunnel timer"

log()  { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
info() { printf '    %s\n' "$*"; }
warn() { printf '\033[33m[aviso]\033[0m %s\n' "$*" >&2; }
die()  { printf '\033[31m[error]\033[0m %s\n' "$*" >&2; exit 1; }
usage() { sed -n '2,23p' "$0" | sed 's/^# \{0,1\}//'; exit "${1:-0}"; }

# ── Argumentos ─────────────────────────────────────────────────────────────────
while [ $# -gt 0 ]; do
  case "$1" in
    --env)          ENV_NAME="${2:?falta valor para --env}"; shift 2 ;;
    --domain)       DOMAIN="${2:?falta valor para --domain}"; shift 2 ;;
    --dir)          DIR="${2:?falta valor para --dir}"; shift 2 ;;
    --ref)          REF="${2:?falta valor para --ref}"; shift 2 ;;
    --tag)          TAG="${2:?falta valor para --tag}"; shift 2 ;;
    --swap-gb)      SWAP_GB="${2:?falta valor para --swap-gb}"; shift 2 ;;
    --skip)         SKIP=",${2:?falta valor para --skip},"; shift 2 ;;
    --skip=*)       SKIP=",${1#--skip=},"; shift ;;
    --demo)         DEMO=1; shift ;;
    --ufw)          UFW=1; shift ;;
    --tailscale-up) TS_UP=1; shift ;;
    --dry-run)      DRY=1; shift ;;
    -h|--help)      usage 0 ;;
    *)              die "Opción desconocida: $1 (usa --help)" ;;
  esac
done

[ -n "$ENV_NAME" ] || die "Falta --env stg|prod"
case "$ENV_NAME" in
  stg|prod) ;;
  *) die "--env debe ser stg o prod (recibí: $ENV_NAME)" ;;
esac
if [ "$ENV_NAME" = "prod" ] && [ "$DEMO" = 1 ]; then
  die "--demo no se permite con --env prod: crearía usuarios con clave conocida (111111) en producción."
fi
[ -n "$DOMAIN" ] || die "Falta --domain (por ejemplo stg.tudominio.cl o erp.tudominio.cl)"
printf '%s' "$DOMAIN" | grep -Eq '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$' \
  || die "--domain no parece un nombre de dominio en minúsculas: $DOMAIN"
case "$DIR" in /*) ;; *) die "--dir debe ser una ruta absoluta: $DIR" ;; esac
[ "$SWAP_GB" -ge 1 ] 2>/dev/null || die "--swap-gb debe ser un número entero positivo"
for s in $(printf '%s' "$SKIP" | tr ',' ' '); do
  case " $STEPS " in *" $s "*) ;; *) die "Paso desconocido en --skip: $s (pasos: $STEPS)" ;; esac
done

enabled() { case "$SKIP" in *",$1,"*) return 1 ;; esac; }

# ── Utilidades ─────────────────────────────────────────────────────────────────
run() { if [ "$DRY" = 1 ]; then info "[dry-run] $*"; else "$@"; fi; }
sudo_() { if [ "$(id -u)" = 0 ]; then "$@"; else sudo "$@"; fi; }
run_sudo() { if [ "$DRY" = 1 ]; then info "[dry-run] sudo $*"; else sudo_ "$@"; fi; }

# Docker puede no estar accesible aún en esta sesión (el grupo `docker` se aplica al volver a entrar).
docker_ok() { docker info >/dev/null 2>&1; }
dk() {
  if docker_ok || [ "$(id -u)" = 0 ]; then docker "$@"; else sudo --preserve-env docker "$@"; fi
}
as_docker() {
  # `sudo -g docker` en lugar de `sg docker -c`: Ubuntu 26.04 ya no trae `sg`.
  if docker_ok || [ "$(id -u)" = 0 ]; then "$@"; else sudo --preserve-env -u "$RUN_USER" -g docker "$@"; fi
}

json_sha() { python3 -c 'import json,sys
d=json.load(sys.stdin)
r=d.get("workflow_runs")
r=[x for x in r if x.get("conclusion")=="success"] if r is not None else None
print((r[0]["head_sha"] if r else "") if r is not None else d.get("sha",""))'; }

gh_api() { curl -fsS -m 20 -H 'Accept: application/vnd.github+json' "https://api.github.com/repos/${REPO}/$1"; }

resolve_ref() {
  if [ -z "$REF" ]; then
    REF=$(gh_api "actions/workflows/images.yml/runs?branch=master&per_page=20" | json_sha) || true
    [ -n "$REF" ] || die "No encontré un build verde de images.yml en master. Pasa --ref <commit> a mano."
    info "Último build verde de imágenes: ${REF:0:7}"
  elif ! printf '%s' "$REF" | grep -Eq '^[0-9a-f]{40}$'; then
    REF=$(gh_api "commits/${REF}" | json_sha) || die "No pude resolver --ref (¿existe en ${REPO}?)"
  fi
  [ -n "$TAG" ] || TAG="sha-${REF:0:7}"
}

random_hex() { python3 -c "import secrets,sys; print(secrets.token_hex(int(sys.argv[1])))" "$1"; }

# ── Pasos ──────────────────────────────────────────────────────────────────────
step_base() {
  log "Paquetes base"
  run_sudo apt-get update -y
  run_sudo apt-get install -y ca-certificates curl python3 rsync ufw unattended-upgrades
}

step_docker() {
  log "Docker"
  if command -v docker >/dev/null 2>&1; then
    info "Docker ya está instalado: $(docker --version 2>/dev/null || true)"
  else
    if [ "$DRY" = 1 ]; then info "[dry-run] curl -fsSL https://get.docker.com | sudo sh"
    else curl -fsSL https://get.docker.com | sudo_ sh; fi
  fi
  if id -nG "$RUN_USER" | tr ' ' '\n' | grep -qx docker; then
    info "$RUN_USER ya está en el grupo docker"
  else
    run_sudo usermod -aG docker "$RUN_USER"
    warn "El grupo docker se aplicará al volver a entrar por SSH; este script sigue con sg/sudo."
  fi
}

step_swap() {
  log "Swap (${SWAP_GB} GB)"
  if [ "$DRY" != 1 ] && swapon --show --noheadings 2>/dev/null | grep -q .; then
    info "Ya hay swap activo; no se toca."; return 0
  fi
  if [ -e /swapfile ]; then warn "/swapfile existe pero no está activo; no lo toco. Revísalo a mano."; return 0; fi
  run_sudo fallocate -l "${SWAP_GB}G" /swapfile
  run_sudo chmod 600 /swapfile
  run_sudo mkswap /swapfile
  run_sudo swapon /swapfile
  if [ "$DRY" = 1 ]; then info "[dry-run] añadir /swapfile a /etc/fstab"
  else grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' | sudo_ tee -a /etc/fstab >/dev/null; fi
}

step_tailscale() {
  log "Tailscale"
  if command -v tailscale >/dev/null 2>&1; then info "Tailscale ya está instalado."
  elif [ "$DRY" = 1 ]; then info "[dry-run] curl -fsSL https://tailscale.com/install.sh | sh"
  else curl -fsSL https://tailscale.com/install.sh | sudo_ sh; fi
  if [ "$TS_UP" = 1 ]; then
    run_sudo tailscale up --ssh
  else
    info "Para unir la VM a tu red: sudo tailscale up --ssh   (o repite con --tailscale-up)"
  fi
}

step_firewall() {
  log "Firewall (ufw)"
  if [ "$UFW" != 1 ]; then
    info "No se activa por defecto: un firewall mal puesto te deja fuera de la VM."
    info "Cuando entres también por la IP de Tailscale, repite con --ufw (cierra todo salvo Tailscale)."
    return 0
  fi
  if [ "$DRY" != 1 ]; then
    command -v tailscale >/dev/null 2>&1 && sudo_ tailscale status >/dev/null 2>&1 \
      || die "Tailscale no está conectado: con --ufw te quedarías sin acceso. Haz primero 'sudo tailscale up --ssh'."
  fi
  run_sudo ufw default deny incoming
  run_sudo ufw allow in on tailscale0
  run_sudo ufw --force enable
  info "Cierra también el puerto 22 en la consola de Oracle cuando confirmes el acceso por Tailscale."
}

DEPLOY_FILES=(
  docker-compose.prod.yml
  nginx/nginx.prod-dev.conf
  scripts/deploy-staging.sh
  scripts/deploy-prod.sh
  scripts/staging-autodeploy.sh
  scripts/staging-status.sh
  scripts/erp-cleanup.sh
  scripts/erp-shell.sh
  scripts/install-shell.sh
  scripts/erp-backup.sh
  scripts/erp-heartbeat.sh
  deploy/backup/env.backup.example
  deploy/backrest/docker-compose.yml
  deploy/systemd/erp-autodeploy.service
  deploy/systemd/erp-autodeploy.timer
  deploy/systemd/erp-backup.service
  deploy/systemd/erp-backup.timer
  deploy/systemd/erp-heartbeat.service
  deploy/systemd/erp-heartbeat.timer
)

step_files() {
  log "Archivos de despliegue desde GitHub (${REPO} @ ${REF:0:7})"
  local f tmp
  tmp=$(mktemp -d)
  for f in "${DEPLOY_FILES[@]}"; do
    mkdir -p "$tmp/$(dirname "$f")"
    curl -fsS -m 30 "https://raw.githubusercontent.com/${REPO}/${REF}/${f}" -o "$tmp/$f" \
      || { rm -rf "$tmp"; die "No pude descargar $f"; }
  done
  for f in "${DEPLOY_FILES[@]}"; do
    if [ "$DRY" = 1 ]; then info "[dry-run] instalar $DIR/$f"; continue; fi
    mkdir -p "$DIR/$(dirname "$f")"
    cat "$tmp/$f" > "$DIR/$f"
  done
  [ "$DRY" = 1 ] || chmod +x "$DIR"/scripts/*.sh
  rm -rf "$tmp"
  info "Listos en $DIR"
  # Atajos de la VM (`erp` lista los comandos útiles al entrar por SSH).
  if [ "$DRY" = 1 ]; then info "[dry-run] instalar atajos en ~/.bashrc"; else ERP_DIR="$DIR" bash "$DIR/scripts/install-shell.sh" >/dev/null && info "Atajos instalados: abre una sesión nueva y escribe «erp»"; fi
}

step_env() {
  log ".env.prod"
  local f="$DIR/.env.prod"
  if [ -f "$f" ]; then
    info "$f ya existe: no se modifica."
    local k
    for k in SECRET_KEY POSTGRES_PASSWORD DATABASE_URL ALLOWED_HOSTS CSRF_TRUSTED_ORIGINS CORS_ALLOWED_ORIGINS; do
      grep -q "^${k}=" "$f" || warn "A $f le falta ${k}."
    done
    grep -q "^ALLOWED_HOSTS=.*${DOMAIN}" "$f" || warn "ALLOWED_HOSTS de $f no incluye ${DOMAIN}."
    return 0
  fi
  if [ "$DRY" = 1 ]; then info "[dry-run] crear $f con claves nuevas para ${DOMAIN}"; return 0; fi
  mkdir -p "$DIR"
  local secret dbpass
  secret=$(random_hex 50)
  dbpass=$(random_hex 16)
  local storage_block extra_block
  if [ "$ENV_NAME" = "prod" ]; then
    # Producción guarda los archivos en R2 (buckets propios) y cifra los secretos con una clave Fernet aparte.
    # Las claves de R2 se completan a mano: el primer despliegue se omite mientras estén vacías.
    storage_block="USE_S3=True
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
AWS_S3_ENDPOINT_URL=https://TU_ACCOUNT_ID.r2.cloudflarestorage.com
AWS_S3_REGION_NAME=auto
AWS_S3_ADDRESSING_STYLE=path
AWS_STORAGE_PUBLIC_BUCKET_NAME=erpgrafico-media-public-prod
AWS_STORAGE_PRIVATE_BUCKET_NAME=erpgrafico-media-private-prod
AWS_STORAGE_BUCKET_NAME=erpgrafico-media-private-prod
AWS_S3_PUBLIC_CUSTOM_DOMAIN=media.${DOMAIN#*.}
AWS_S3_CUSTOM_DOMAIN="
    extra_block="TUU_ENCRYPTION_KEY=$(python3 -c 'import base64,secrets; print(base64.urlsafe_b64encode(secrets.token_bytes(32)).decode())')"
  else
    storage_block="USE_S3=False"
    extra_block=""
  fi
  (
    umask 077
    cat > "$f" <<EOF
DEBUG=0
SECRET_KEY=${secret}
POSTGRES_DB=erpgrafico
POSTGRES_USER=postgres
POSTGRES_PASSWORD=${dbpass}
DATABASE_URL=postgres://postgres:${dbpass}@db:5432/erpgrafico
REDIS_URL=redis://redis:6379
ALLOWED_HOSTS=localhost,127.0.0.1,backend,${DOMAIN}
CSRF_TRUSTED_ORIGINS=http://localhost:8080,https://${DOMAIN}
CORS_ALLOWED_ORIGINS=http://localhost:8080,https://${DOMAIN}
${storage_block}
EMAIL_BACKEND=django.core.mail.backends.console.EmailBackend
DEFAULT_FROM_EMAIL=noreply@erpgrafico.local
EOF
    [ -z "$extra_block" ] || printf '%s\n' "$extra_block" >> "$f"
  )
  info "Creado $f (permisos 600) con claves aleatorias."
  warn "GUARDA UNA COPIA de $f en tu gestor de contraseñas (el script no la vuelve a mostrar)."
  if [ "$ENV_NAME" = "prod" ]; then
    warn "SECRET_KEY y TUU_ENCRYPTION_KEY son irrecuperables: sin ellas, los secretos cifrados de la base no se pueden leer ni con un respaldo."
    warn "Completa AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY y AWS_S3_ENDPOINT_URL (R2) en $f antes del primer despliegue."
  fi
}

step_deploy() {
  log "Primer despliegue (${TAG})"
  if [ "$DRY" = 1 ]; then info "[dry-run] ERP_ENV=${ENV_NAME} en $DIR/.env; (cd $DIR && ./scripts/deploy-$([ "$ENV_NAME" = prod ] && echo prod || echo staging).sh $TAG)"; return 0; fi
  # Compose elige la imagen del frontend por ERP_ENV (-stg / -prod); deploy-staging.sh solo pone stg si falta.
  touch "$DIR/.env"; chmod 600 "$DIR/.env"
  if grep -q '^ERP_ENV=' "$DIR/.env"; then
    [ "$(grep '^ERP_ENV=' "$DIR/.env" | cut -d= -f2-)" = "$ENV_NAME" ] \
      || die "$DIR/.env ya tiene ERP_ENV distinto de ${ENV_NAME}: esta carpeta pertenece a otro entorno."
  else
    echo "ERP_ENV=${ENV_NAME}" >> "$DIR/.env"
  fi
  if [ "$ENV_NAME" = "prod" ]; then
    grep -Eq '^AWS_ACCESS_KEY_ID=.+' "$DIR/.env.prod" 2>/dev/null \
      || { warn "R2 sin completar en $DIR/.env.prod: omito el primer despliegue. Complétalo y ejecuta ./scripts/deploy-prod.sh $TAG"; return 0; }
  fi
  if [ "$ENV_NAME" = "prod" ]; then
    # Mismas guardas que el despliegue manual (imagen -prod, R2, TUU_ENCRYPTION_KEY); sin pregunta: es la instalación.
    ( cd "$DIR" && as_docker bash ./scripts/deploy-prod.sh "$TAG" --yes )
  else
    ( cd "$DIR" && as_docker bash ./scripts/deploy-staging.sh "$TAG" )
  fi
}

step_demo() {
  log "Datos de demostración"
  if [ "$DEMO" != 1 ]; then info "Omitido (usa --demo). Son usuarios con clave 111111: solo pruebas, detrás de Access."; return 0; fi
  warn "Se crearán usuarios admin, gerente, ventas… con la clave 111111. No publiques el sitio sin Cloudflare Access."
  if [ "$DRY" = 1 ]; then info "[dry-run] exec -e DEBUG=1 backend python manage.py setup_demo_data"; return 0; fi
  ( cd "$DIR" && as_docker docker compose -f docker-compose.prod.yml -p erpgrafico-prod \
      exec -T -e DEBUG=1 backend python manage.py setup_demo_data )
}

step_tunnel() {
  log "Túnel de Cloudflare"
  if [ "$DRY" = 1 ]; then info "[dry-run] pedir el token y crear el contenedor cloudflared"; return 0; fi
  local state
  state=$(dk inspect -f '{{.State.Status}}' cloudflared 2>/dev/null || true)
  case "$state" in
    running)    info "El contenedor cloudflared ya corre; no se toca."; return 0 ;;
    "")         ;;
    *)          warn "cloudflared existe pero está '$state'. Revisa 'docker logs cloudflared' y, si el token era inválido, 'docker rm -f cloudflared' y repite."; return 0 ;;
  esac
  if [ ! -t 0 ]; then
    warn "Sin terminal interactiva: omito el túnel. Repite el script en una sesión SSH normal (o ejecuta el paso a mano, §8 del playbook)."
    return 0
  fi
  info "ANTES de continuar: en Cloudflare crea la aplicación de Access para ${DOMAIN} (§8 del playbook)."
  info "Token: Zero Trust → Networks → Tunnels → tu túnel → Docker. Empieza por 'eyJ'. No lo pegues en chats."
  local token=""
  read -rsp "Token del túnel (Enter vacío para omitir): " token; echo
  [ -n "$token" ] || { info "Omitido."; return 0; }
  local len=${#token}
  case "$token" in eyJ*) ;; *) unset token; die "El token no empieza por eyJ: pegado incompleto o equivocado." ;; esac
  [ "$len" -ge 100 ] || { unset token; die "El token es demasiado corto (${len} caracteres): pegado incompleto."; }
  TUNNEL_TOKEN="$token" dk run -d --name cloudflared --restart unless-stopped --network host \
    -e TUNNEL_TOKEN cloudflare/cloudflared:latest tunnel --no-autoupdate run >/dev/null
  unset token TUNNEL_TOKEN
  info "Conector creado. Comprueba que el túnel esté Healthy y agrega la ruta http://localhost:8080 (§8 paso 5)."
}

step_timer() {
  log "Despliegue automático (timer de systemd)"
  if [ "$ENV_NAME" = "prod" ]; then
    info "Producción NO se despliega sola: usa ./scripts/deploy-prod.sh sha-<7> (pide confirmación). Timer de despliegue omitido."
    log "Latido de producción (timer de systemd)"
    if [ "$DRY" = 1 ]; then info "[dry-run] instalar el timer erp-heartbeat"; else DIR="$DIR" bash "$DIR/scripts/erp-heartbeat.sh" install || warn "no pude instalar el latido: ejecútalo a mano (erp-heartbeat.sh install)"; fi
    return 0
  fi
  local unit
  for unit in erp-autodeploy.service erp-autodeploy.timer; do
    if [ "$DRY" = 1 ]; then info "[dry-run] instalar /etc/systemd/system/$unit"; continue; fi
    sed -e "s|^User=.*|User=${RUN_USER}|" \
        -e "s|/home/ubuntu/erp|${DIR}|g" \
        "$DIR/deploy/systemd/$unit" | sudo_ tee "/etc/systemd/system/$unit" >/dev/null
  done
  run_sudo systemctl daemon-reload
  run_sudo systemctl enable --now erp-autodeploy.timer
  [ "$DRY" = 1 ] || systemctl list-timers erp-autodeploy.timer --no-pager || true
}

# ── Orquestación ───────────────────────────────────────────────────────────────
[ "$DRY" = 1 ] && warn "Modo --dry-run: no se cambia nada."
[ "$(id -u)" != 0 ] || warn "Se ejecuta como root: el usuario del timer será root. Mejor usa un usuario normal con sudo."

if enabled files || enabled deploy; then resolve_ref; fi

enabled base      && step_base
enabled docker    && step_docker
enabled swap      && step_swap
enabled tailscale && step_tailscale
enabled firewall  && step_firewall
enabled files     && step_files
enabled env       && step_env
enabled deploy    && step_deploy
enabled demo      && step_demo
enabled tunnel    && step_tunnel
enabled timer     && step_timer

log "Listo. Lo que queda es manual (paneles de terceros)"
if [ "$ENV_NAME" = "prod" ]; then
cat <<EOF
    1. Cloudflare Access para ${DOMAIN} con los correos autorizados (Zero Trust → Access → Applications).
    2. Túnel propio de esta VM y ruta: ${DOMAIN} → http://localhost:8080 (§8 del playbook).
    3. R2: buckets y token propios de producción; complétalos en ${DIR}/.env.prod (AWS_*).
    4. Desde tu PC, con gh instalado:
         gh variable set PROD_API_URL --body "https://${DOMAIN}/api"
         gh workflow run images.yml --ref master
       y cuando termine el build:  cd ${DIR} && ./scripts/deploy-prod.sh sha-<nuevo>
    5. Copia ${DIR}/.env.prod a tu gestor de contraseñas (SECRET_KEY y TUU_ENCRYPTION_KEY no se recuperan).
    6. Prueba: https://${DOMAIN} en incógnito debe pedir el código de Access.
EOF
exit 0
fi
cat <<EOF
    1. Cloudflare Access para ${DOMAIN} (Zero Trust → Access → Applications) con tu correo.
    2. Túnel y ruta: Rutas → Agregar → Aplicación publicada → ${DOMAIN} → http://localhost:8080
    3. Desde tu PC, con gh instalado:
         gh variable set STG_API_URL --body "https://${DOMAIN}/api"
         gh workflow run images.yml --ref master
       y cuando termine el build:  cd ${DIR} && ./scripts/deploy-staging.sh sha-<nuevo>
    4. Copia ${DIR}/.env.prod a tu gestor de contraseñas.
    5. Prueba: https://${DOMAIN} en incógnito debe pedir el código de Access.
EOF
true

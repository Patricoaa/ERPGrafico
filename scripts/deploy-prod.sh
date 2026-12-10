#!/usr/bin/env bash
# Despliega en la VM de PRODUCCIÓN una versión ya publicada en GHCR, con confirmación y guardas.
#   ./scripts/deploy-prod.sh sha-1a2b3c4          # pide escribir la versión para confirmar
#   ./scripts/deploy-prod.sh sha-1a2b3c4 --yes    # sin preguntar (solo para volver atrás con urgencia)
# Se ejecuta desde la carpeta del proyecto (~/erp). Para volver atrás, despliega la versión anterior
# (la actual se imprime antes de confirmar). Producción NO usa el timer de autodespliegue.
set -euo pipefail

REPO_IMAGES="${REPO_IMAGES:-ghcr.io/patricoaa/erpgrafico}"
TAG="${1:?Uso: $0 sha-<7 caracteres> [--yes]}"
YES=0
[ "${2:-}" = "--yes" ] && YES=1
die() { printf '\033[31m[error]\033[0m %s\n' "$*" >&2; exit 1; }

printf '%s' "$TAG" | grep -Eq '^sha-[0-9a-f]{7}$' || die "La versión debe ser sha-<7 hex>, recibí: $TAG"
[ -f .env ] || die "No hay .env en $(pwd): ejecútalo desde la carpeta del proyecto (~/erp)."
[ "$(grep '^ERP_ENV=' .env | cut -d= -f2-)" = "prod" ] \
  || die "Esta carpeta no es de producción (ERP_ENV != prod). Para pruebas usa scripts/deploy-staging.sh."
[ -f .env.prod ] || die "Falta .env.prod."

# Con R2 activo no se despliega con las claves vacías: el sistema arrancaría y fallaría al subir archivos.
if grep -q '^USE_S3=True' .env.prod; then
  for k in AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY; do
    grep -Eq "^${k}=.+" .env.prod || die "${k} está vacío en .env.prod (R2). Complétalo antes de desplegar."
  done
  grep -Eq '^AWS_S3_ENDPOINT_URL=https://[a-z0-9]{10,}\.r2\.cloudflarestorage\.com' .env.prod \
    || die "AWS_S3_ENDPOINT_URL de .env.prod no parece un endpoint de R2 (cambia TU_ACCOUNT_ID)."
fi
grep -Eq '^TUU_ENCRYPTION_KEY=.+' .env.prod \
  || die "Falta TUU_ENCRYPTION_KEY en .env.prod: sin ella los secretos cifrados dependen de SECRET_KEY."

# Las dos imágenes tienen que existir: el frontend de producción lleva sufijo -prod (variable PROD_API_URL).
for img in "erp-backend:${TAG}" "erp-frontend:${TAG}-prod"; do
  docker manifest inspect "${REPO_IMAGES}/${img}" >/dev/null 2>&1 \
    || die "No existe ${REPO_IMAGES}/${img}. Si falta la del frontend: define PROD_API_URL y ejecuta el workflow 'Build Images' (docs/30-playbooks/deploy-oracle-vm.md, sección «Producción»)."
done

current=$(grep '^ERP_TAG=' .env | cut -d= -f2- || true)
echo "Producción: versión actual ${current:-(ninguna)}  →  nueva ${TAG}"
echo "Para volver atrás: ./scripts/deploy-prod.sh ${current:-<versión anterior>}"
echo "Recuerda: ¿hay un respaldo reciente de la base? (docs/30-playbooks/backup-and-restore-postgres.md)"
if [ "$YES" != 1 ]; then
  read -r -p "Escribe la versión nueva (${TAG}) para confirmar: " answer
  [ "$answer" = "$TAG" ] || die "Confirmación distinta: cancelado, no se cambió nada."
fi

exec bash ./scripts/deploy-staging.sh "$TAG"

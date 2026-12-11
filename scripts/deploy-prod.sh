#!/usr/bin/env bash
# Despliega en la VM de PRODUCCIÓN una versión ya publicada en GHCR, con confirmación y guardas.
#   ./scripts/deploy-prod.sh sha-1a2b3c4          # pide escribir la versión para confirmar
#   ./scripts/deploy-prod.sh sha-1a2b3c4 --yes    # sin preguntar (solo para volver atrás con urgencia)
# Se ejecuta desde la carpeta del proyecto (~/erp). Para volver atrás, despliega la versión anterior
# (la actual se imprime antes de confirmar). Producción NO usa el timer de autodespliegue.
set -euo pipefail

REPO_IMAGES="${REPO_IMAGES:-ghcr.io/patricoaa/erpgrafico}"
REPO="${REPO:-Patricoaa/ERPGrafico}"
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
if grep -q '^USE_S3=True' .env.prod && ! grep -Eq '^AWS_S3_PUBLIC_CUSTOM_DOMAIN=.+' .env.prod; then
  echo "AVISO: falta AWS_S3_PUBLIC_CUSTOM_DOMAIN en .env.prod: las imágenes públicas (productos, logo) no cargarán." >&2
  echo "       (docs/30-playbooks/deploy-oracle-vm.md §15, paso del dominio de media)" >&2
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

# Qué cambia: commits y migraciones entre las dos versiones (API pública de GitHub; si falla, se sigue sin ella).
if [ -n "$current" ] && [ "$current" != "$TAG" ]; then
  echo
  echo "── Qué cambia (${current} → ${TAG}) ──"
  curl -fsS -m 20 -H 'Accept: application/vnd.github+json' \
      "https://api.github.com/repos/${REPO}/compare/${current#sha-}...${TAG#sha-}" 2>/dev/null \
    | python3 -c '
import json, re, sys
try:
    d = json.load(sys.stdin)
except ValueError:
    print("  (no pude leer la comparación de GitHub)"); sys.exit(0)
if d.get("status") == "behind":
    print("  ⚠ ES UNA VERSIÓN ANTERIOR: esto es volver atrás.")
commits = d.get("commits", [])
print("  %s commit(s), %s archivo(s) cambiado(s)" % (d.get("total_commits", len(commits)), len(d.get("files", []))))
for c in commits[:25]:
    print("   -", c["commit"]["message"].splitlines()[0][:110])
if len(commits) > 25:
    print("   … y %d más" % (len(commits) - 25))
migs = [f["filename"] for f in d.get("files", []) if re.search(r"backend/.+/migrations/\d{4}_.+\.py$", f["filename"])]
if migs:
    print("  ⚠ INCLUYE %d MIGRACIÓN(ES) DE BASE DE DATOS (no se revierten solas); haz el respaldo antes:" % len(migs))
    for m in migs[:10]:
        print("     ", m)
' || echo "  (no pude consultar GitHub: revisa los cambios a mano en https://github.com/${REPO}/compare/${current#sha-}...${TAG#sha-})"
  echo
fi
echo "Antes de confirmar: ¿esta versión ya se probó en pruebas? ¿hay un respaldo de la base de hoy?"
echo "  (docs/30-playbooks/release-to-production.md)"
if [ "$YES" != 1 ]; then
  read -r -p "Escribe la versión nueva (${TAG}) para confirmar: " answer
  [ "$answer" = "$TAG" ] || die "Confirmación distinta: cancelado, no se cambió nada."
fi

exec bash ./scripts/deploy-staging.sh "$TAG"

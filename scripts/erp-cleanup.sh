#!/usr/bin/env bash
# Libera disco de Docker en la VM: imágenes antiguas del ERP y caché de construcción.
# Lo ejecutan deploy-staging.sh antes de cada despliegue y el atajo `erp-cleanup`.
#
#   scripts/erp-cleanup.sh                  # conserva la versión desplegada
#   scripts/erp-cleanup.sh sha-1a2b3c4      # conserva además esas versiones
#
# Nunca borra volúmenes (datos), contenedores ni imágenes de otros proyectos.
set -euo pipefail

DIR="${ERP_DIR:-$HOME/erp}"
PREFIX="ghcr.io/patricoaa/erpgrafico/"

keep=("$@")
current=$(grep -s '^ERP_TAG=' "$DIR/.env" | cut -d= -f2- || true)
[ -n "$current" ] && keep+=("$current")
in_use=$(docker ps -a --format '{{.Image}}')

removed=0
while read -r image; do
  [[ $image == "$PREFIX"* ]] || continue
  grep -qxF "$image" <<<"$in_use" && continue
  # El frontend publica `sha-xxxxxxx-stg` / `-prod`: se compara la versión sin el entorno.
  tag=${image##*:}; tag=${tag%-stg}; tag=${tag%-prod}
  for kept in "${keep[@]}"; do [ "$tag" = "$kept" ] && continue 2; done
  if docker rmi "$image" >/dev/null; then removed=$((removed + 1)); else echo "  no se pudo borrar $image"; fi
done < <(docker images --format '{{.Repository}}:{{.Tag}}')

# Docker admite una sola poda a la vez: si hay otra en curso se avisa y no es un error.
docker image prune -f >/dev/null || echo "  no se pudieron podar las imágenes sin etiqueta"
docker builder prune -af >/dev/null || echo "  no se pudo vaciar la caché de construcción"

echo "Imágenes antiguas borradas: ${removed}. Disco: $(df -P / | awk 'NR==2 {print $5}') usado."

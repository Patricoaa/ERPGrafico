#!/usr/bin/env bash
# Instala los atajos de la VM (scripts/erp-shell.sh) en el ~/.bashrc del usuario actual. Idempotente.
#   bash ~/erp/scripts/install-shell.sh            # instala
#   bash ~/erp/scripts/install-shell.sh --remove   # quita el bloque
# Después abre una sesión nueva (o `source ~/.bashrc`) y escribe `erp`.
set -euo pipefail

DIR="${ERP_DIR:-$HOME/erp}"
RC="${BASHRC:-$HOME/.bashrc}"
BEGIN="# >>> erpgrafico shell >>>"
END="# <<< erpgrafico shell <<<"

touch "$RC"
# Quita un bloque previo (si lo hay) para poder repetirlo sin duplicar.
tmp=$(mktemp)
awk -v b="$BEGIN" -v e="$END" '$0==b{skip=1} !skip{print} $0==e{skip=0}' "$RC" > "$tmp"
cat "$tmp" > "$RC"; rm -f "$tmp"

if [ "${1:-}" = "--remove" ]; then echo "Atajos quitados de $RC"; exit 0; fi

cat >> "$RC" <<BLOCK
$BEGIN
export ERP_DIR="$DIR"
[ -f "\$ERP_DIR/scripts/erp-shell.sh" ] && . "\$ERP_DIR/scripts/erp-shell.sh"
$END
BLOCK
echo "Listo. Abre una sesión nueva (o ejecuta: source $RC) y escribe: erp"

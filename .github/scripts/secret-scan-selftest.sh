#!/usr/bin/env bash
# Self-test del escaneo de secretos: demuestra que las reglas de `.gitleaks.toml` y el rango de git
# del job `Security Scan` siguen detectando. Los valores son inventados y se componen en runtime
# para que este archivo no se marque a sí mismo al versionarse.
#
# Uso: .github/scripts/secret-scan-selftest.sh [config] [log-opts-extra]
set -euo pipefail

cfg=$(realpath "${1:-.gitleaks.toml}")
extra=${2:-}
image=ghcr.io/gitleaks/gitleaks:v8.30.1
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

fail() {
  echo "::error::secret scan self-test: $*"
  [ -z "${out:-}" ] || echo "$out"
  exit 1
}

scan() { # <dir|git> <path> [git log opts]
  local mode=$1 path=$2
  shift 2
  docker run --rm -v "$path:/scan:ro" -v "$cfg:/cfg.toml:ro" "$image" "$mode" /scan \
    --config /cfg.toml --redact --verbose --no-banner --no-color "$@" 2>&1 || true
}

# 1. Cada formato en su propio archivo: así también se prueban las `keywords` (prefiltro).
pw=S3cret"Passw0rd"
i=0
for url in "postgresql+psycopg://erp:$pw@db.example.com/erp" \
           "redis://:$pw@cache.example.com:6379" \
           "smtp://mailer:$pw@mail.example.com:587" \
           "amqp://celery:$pw@rabbit.example.com:5672//" \
           "https://oauth2:$pw@gitlab.example.com/org/repo.git"; do
  i=$((i + 1))
  printf 'URL=%s\n' "$url" > "$work/case-$i.txt"
done
printf 'nothing to see here\n' > "$work/clean.txt"
out=$(scan dir "$work")
found=$(grep -c 'RuleID:' <<<"$out" || true)
[ "$found" -eq 5 ] || fail "se esperaban 5 formatos detectados, hubo $found"
if grep -q clean.txt <<<"$out"; then
  fail "el archivo limpio se marcó como hallazgo"
fi

# 2. Un secreto introducido al resolver un conflicto solo vive en el commit de merge: sin el flag
#    del job, `git log` oculta su diff y el escaneo no lo ve.
mkdir "$work/git"
cd "$work/git"
git init -q .
git config user.email selftest@example.invalid
git config user.name selftest
printf 'a\n' > f.txt
git add . && git commit -qm base
git checkout -qb feature
printf 'b\n' > f.txt && git commit -qam feature
git checkout -q master
printf 'c\n' > f.txt && git commit -qam master
git merge feature >/dev/null 2>&1 || true
printf 'DJANGO_SECRET_KEY=Merge%s\n' 'S3cret0123456789abcd' > f.txt
git add f.txt && git commit -qm merge
out=$(scan git "$work/git" --log-opts="${extra:+$extra }-1 HEAD")
if ! grep -q 'RuleID:' <<<"$out"; then
  fail "no se detecta el secreto resuelto en un merge (log-opts extra: '${extra}')"
fi

echo "secret scan self-test: OK"

#!/bin/sh

set -e

# Espera a la base de datos y aplica migraciones.
#   DB_WAIT_ATTEMPTS  intentos antes de rendirse (60 → ~2 min con el intervalo por defecto)
#   DB_WAIT_INTERVAL  segundos entre intentos
# Al agotar los intentos se muestra el error real de conexión (sin la URL ni la clave) y el
# contenedor termina con error, para que `restart:` y los logs lo hagan visible en vez de
# quedar esperando para siempre.
if [ "$SKIP_MIGRATIONS" != "true" ]; then
    MAX_ATTEMPTS="${DB_WAIT_ATTEMPTS:-60}"
    INTERVAL="${DB_WAIT_INTERVAL:-2}"
    echo "Waiting for database to be ready..."

    if [ -n "$DATABASE_URL" ]; then
        TARGET="DATABASE_URL"
        db_check() { python -c "import os; import psycopg2; psycopg2.connect(os.environ['DATABASE_URL'])" 2>&1; }
    else
        TARGET="${DB_HOST:-db}"
        db_check() { pg_isready -h "${DB_HOST:-db}" -U "${POSTGRES_USER:-postgres}" 2>&1; }
    fi

    attempt=1
    until DB_ERROR=$(db_check); do
        if [ "$attempt" -ge "$MAX_ATTEMPTS" ]; then
            echo "ERROR: database not reachable after ${attempt} attempts (${TARGET})." >&2
            echo "Last error: $(printf '%s' "$DB_ERROR" | tail -n 1)" >&2
            exit 1
        fi
        echo "  Database not ready (${TARGET}, attempt ${attempt}/${MAX_ATTEMPTS}), retrying in ${INTERVAL}s..."
        attempt=$((attempt + 1))
        sleep "$INTERVAL"
    done
    echo "Database is ready. Applying migrations..."
    python manage.py migrate
fi

echo "Starting server..."
exec "$@"

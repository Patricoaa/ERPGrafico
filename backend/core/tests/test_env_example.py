"""
`.env.example` debe coincidir con lo que el backend lee (issue #620).

Al desplegar un servidor nuevo siguiendo `.env.example` el backend no arrancaba porque el archivo
documentaba `DJANGO_SECRET_KEY` y `settings.py` lee `SECRET_KEY`. Este test ata ambos: cada variable
obligatoria fuera de desarrollo tiene que estar documentada en el ejemplo **y** ser leída por
`config/settings.py` con ese mismo nombre.
"""

import re
from pathlib import Path

import pytest
from django.conf import settings

pytestmark = pytest.mark.ci_gate

REPO_ROOT = Path(settings.BASE_DIR).parent
ENV_EXAMPLE = REPO_ROOT / ".env.example"
SETTINGS_PY = Path(settings.BASE_DIR) / "config" / "settings.py"

# Con DEBUG=0 (pruebas/producción) el backend necesita estas variables o rechaza peticiones.
REQUIRED_OUTSIDE_DEBUG = (
    "SECRET_KEY",
    "ALLOWED_HOSTS",
    "CSRF_TRUSTED_ORIGINS",
    "CORS_ALLOWED_ORIGINS",
    "DATABASE_URL",
    "REDIS_URL",
)
# Nombres que se usaron por error en documentos y que el código no lee.
WRONG_NAMES = ("DJANGO_SECRET_KEY",)

ACTIVE_KEY_RE = re.compile(r"^([A-Z][A-Z0-9_]*)=", re.MULTILINE)


def _documented_keys() -> set[str]:
    return set(ACTIVE_KEY_RE.findall(ENV_EXAMPLE.read_text(encoding="utf-8")))


def test_env_example_documents_required_variables():
    missing = sorted(set(REQUIRED_OUTSIDE_DEBUG) - _documented_keys())
    assert not missing, f".env.example no documenta (sin comentar): {', '.join(missing)}"


def test_required_variables_are_really_read_by_settings():
    source = SETTINGS_PY.read_text(encoding="utf-8")
    unread = [k for k in REQUIRED_OUTSIDE_DEBUG if f'"{k}"' not in source and f"'{k}'" not in source]
    assert not unread, (
        "config/settings.py ya no lee estas variables con ese nombre; actualiza .env.example y el "
        f"playbook deploy-oracle-vm.md: {', '.join(unread)}"
    )


def test_env_example_does_not_use_names_the_backend_ignores():
    wrong = sorted(set(WRONG_NAMES) & _documented_keys())
    assert not wrong, f".env.example usa nombres que el backend no lee: {', '.join(wrong)}"


def test_empty_database_url_falls_back_to_db_host():
    """`DATABASE_URL=` vacío (como lo deja .env.example) no debe anular el DB_HOST del compose.

    Fallaba con «settings.DATABASES is improperly configured. Please supply the ENGINE value»
    al levantar el dev server en Oracle: `dj_database_url.config()` devolvía {} con la variable vacía.
    """
    import os
    import subprocess
    import sys

    env = {
        **os.environ,
        "DEBUG": "1",
        "DATABASE_URL": "",
        "DB_HOST": "db",
        "POSTGRES_DB": "erpgrafico",
        "POSTGRES_USER": "postgres",
        "POSTGRES_PASSWORD": "clave-de-prueba",
        "DJANGO_SETTINGS_MODULE": "config.settings",
        "CACHE_BACKEND": "locmem",
        "CHANNEL_BACKEND": "locmem",
    }
    code = "from django.conf import settings as s; d = s.DATABASES['default']; print(d['ENGINE'], d['HOST'])"
    out = subprocess.run(
        [sys.executable, "-c", code], cwd=settings.BASE_DIR, env=env, capture_output=True, text=True, timeout=60
    )
    assert out.returncode == 0, out.stderr[-800:]
    assert "postgresql" in out.stdout and out.stdout.split()[-1] == "db", out.stdout

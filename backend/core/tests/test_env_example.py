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

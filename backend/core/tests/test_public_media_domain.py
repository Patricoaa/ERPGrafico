"""
El bucket público de media usa URLs sin firma: en R2 solo se sirven por un dominio propio (AWS_S3_PUBLIC_CUSTOM_DOMAIN).
Sin él la URL apunta al endpoint de la API de S3 y responde HTTP 400 (se vio en producción). El dominio NO debe afectar
al bucket privado, cuyas URLs van firmadas contra el endpoint.
"""

import subprocess
import sys

import pytest
from django.conf import settings

pytestmark = pytest.mark.ci_gate

SNIPPET = (
    "from core.storages import PublicMediaStorage as Pub, PrivateMediaStorage as Priv; "
    "print(Pub().url('logo/a.png')); print(Priv().url('docs/b.pdf'))"
)


def _urls(**extra):
    env = {
        "PATH": "/usr/bin:/bin",
        "DJANGO_SETTINGS_MODULE": "config.settings",
        "SECRET_KEY": "x" * 60,
        "ALLOWED_HOSTS": "localhost",
        "CACHE_BACKEND": "locmem",
        "CHANNEL_BACKEND": "locmem",
        "DEBUG": "0",
        "USE_S3": "True",
        "AWS_ACCESS_KEY_ID": "clave-de-prueba",
        "AWS_SECRET_ACCESS_KEY": "valor-de-prueba",
        "AWS_S3_ENDPOINT_URL": "https://abc123abc123.r2.cloudflarestorage.com",
        "AWS_S3_REGION_NAME": "auto",
        "AWS_S3_CUSTOM_DOMAIN": "",
        "AWS_STORAGE_PUBLIC_BUCKET_NAME": "pub-prod",
        "AWS_STORAGE_PRIVATE_BUCKET_NAME": "priv-prod",
        **extra,
    }
    out = subprocess.run(
        [sys.executable, "-c", SNIPPET], cwd=settings.BASE_DIR, env=env, capture_output=True, text=True, timeout=90
    )
    assert out.returncode == 0, out.stderr[-1000:]
    public, private = out.stdout.split()[-2:]
    return public, private


def test_public_files_are_served_from_their_own_domain_and_private_stay_signed():
    public, private = _urls(AWS_S3_PUBLIC_CUSTOM_DOMAIN="media.ejemplo.cl")
    assert public == "https://media.ejemplo.cl/logo/a.png"
    assert private.startswith("https://abc123abc123.r2.cloudflarestorage.com/priv-prod/docs/b.pdf?")
    assert "X-Amz-Signature=" in private


def test_without_the_domain_the_public_url_points_at_the_s3_api_endpoint():
    """Documenta el estado roto (HTTP 400 en R2) que el aviso de deploy-prod.sh intenta evitar."""
    public, _ = _urls()
    assert public == "https://abc123abc123.r2.cloudflarestorage.com/pub-prod/logo/a.png"


def test_prod_guards_and_templates_know_the_public_domain():
    root = __import__("pathlib").Path(settings.BASE_DIR).parent
    assert "AWS_S3_PUBLIC_CUSTOM_DOMAIN=media.${DOMAIN#*.}" in (root / "scripts/bootstrap-vm.sh").read_text()
    assert "AWS_S3_PUBLIC_CUSTOM_DOMAIN" in (root / "scripts/deploy-prod.sh").read_text()
    assert "AWS_S3_PUBLIC_CUSTOM_DOMAIN=" in (root / ".env.example").read_text()

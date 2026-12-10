"""
Endurecimiento para exponer producción sin Cloudflare Access (login como única barrera).

- Límite de intentos de login por IP que no se esquiva cambiando X-Forwarded-For.
- Token de acceso corto y cookies seguras fuera de DEBUG.
- nginx entrega la IP y el esquema reales (probado con un nginx real a mano; aquí, la configuración).
"""

import re
import subprocess
import sys
from pathlib import Path

import pytest
from django.conf import settings
from django.core.cache import cache
from rest_framework.test import APIClient
from rest_framework.throttling import ScopedRateThrottle

pytestmark = pytest.mark.ci_gate

NGINX = Path(settings.BASE_DIR).parent / "nginx" / "nginx.prod-dev.conf"


@pytest.mark.django_db
def test_login_is_throttled_per_ip_and_x_forwarded_for_cannot_dodge_it(monkeypatch):
    monkeypatch.setitem(ScopedRateThrottle.THROTTLE_RATES, "login", "3/minute")
    cache.clear()
    client = APIClient()
    codes = []
    for i in range(1, 6):
        # Quien llama cambia lo que quiere a la izquierda; el último valor lo escribe el proxy de confianza.
        response = client.post(
            "/api/token/",
            {"username": "nadie", "password": "mala"},
            format="json",
            HTTP_X_FORWARDED_FOR=f"{i}.{i}.{i}.{i}, 10.9.9.9",
        )
        codes.append(response.status_code)
    cache.clear()
    assert codes[:3] == [401, 401, 401], codes
    assert codes[3:] == [429, 429], codes


def _settings_of(**env):
    base = {
        "PATH": "/usr/bin:/bin",
        "DJANGO_SETTINGS_MODULE": "config.settings",
        "SECRET_KEY": "x" * 60,
        "ALLOWED_HOSTS": "localhost",
        "CACHE_BACKEND": "locmem",
        "CHANNEL_BACKEND": "locmem",
        **env,
    }
    code = (
        "from django.conf import settings as s; "
        "print(s.SIMPLE_JWT['ACCESS_TOKEN_LIFETIME'].total_seconds() / 60, "
        "getattr(s, 'SESSION_COOKIE_SECURE', False), getattr(s, 'CSRF_COOKIE_SECURE', False), "
        "getattr(s, 'SECURE_PROXY_SSL_HEADER', None) is not None, s.REST_FRAMEWORK['NUM_PROXIES'], "
        "s.REST_FRAMEWORK['DEFAULT_THROTTLE_RATES']['login'])"
    )
    out = subprocess.run(
        [sys.executable, "-c", code], cwd=settings.BASE_DIR, env=base, capture_output=True, text=True, timeout=60
    )
    assert out.returncode == 0, out.stderr[-800:]
    return out.stdout.split()


def test_production_settings_are_hardened_by_default():
    minutes, session, csrf, proxy_header, proxies, login = _settings_of(DEBUG="0")
    assert float(minutes) == 60.0
    assert (session, csrf, proxy_header) == ("True", "True", "True")
    assert proxies == "1" and login == "10/minute"


def test_development_keeps_its_comfort_defaults():
    minutes, session, csrf, proxy_header, _, login = _settings_of(DEBUG="1")
    assert float(minutes) == 24 * 60
    assert (session, csrf, proxy_header) == ("False", "False", "False")
    assert login == "1000/minute"


def test_hardening_is_overridable_by_environment():
    minutes, session, *_ = _settings_of(DEBUG="0", JWT_ACCESS_MINUTES="15", SECURE_COOKIES="0")
    assert float(minutes) == 15.0 and session == "False"


def test_nginx_resolves_real_ip_and_never_trusts_a_client_supplied_forwarded_for():
    conf = NGINX.read_text()
    assert "real_ip_header   CF-Connecting-IP;" in conf
    assert "set_real_ip_from 127.0.0.1;" in conf and "set_real_ip_from 172.16.0.0/12;" in conf
    assert "$proxy_add_x_forwarded_for" not in conf, "agregar a la cabecera del cliente permite falsificarla"
    assert len(re.findall(r"X-Forwarded-For \$remote_addr;", conf)) >= 3
    assert "X-Forwarded-Proto $forwarded_proto;" in conf and "map $http_x_forwarded_proto $forwarded_proto" in conf

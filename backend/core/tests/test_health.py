"""`/api/health/`: endpoint para monitores externos (sin sesión, comprueba base de datos y caché, sin exponer datos)."""

from unittest import mock

import pytest
from django.db import OperationalError
from rest_framework.test import APIClient

pytestmark = [pytest.mark.ci_gate, pytest.mark.django_db]


def test_health_is_public_and_reports_ok():
    response = APIClient().get("/api/health/")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "ok", "cache": "ok"}


def test_health_returns_503_when_the_database_is_down():
    with mock.patch("core.views.connection") as connection:
        connection.cursor.side_effect = OperationalError("sin conexión")
        response = APIClient().get("/api/health/")
    assert response.status_code == 503
    assert response.json()["status"] == "error" and response.json()["database"] == "error"
    assert "sin conexión" not in response.content.decode(), "no se filtra el detalle del error"


def test_health_returns_503_when_the_cache_is_down():
    with mock.patch("core.views.cache") as cache:
        cache.set.side_effect = ConnectionError("redis caído")
        response = APIClient().get("/api/health/")
    assert response.status_code == 503 and response.json()["cache"] == "error"

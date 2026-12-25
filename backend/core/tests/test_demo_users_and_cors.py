"""Herramientas de prueba (auditoría UI/UX, P2-23): usuarios de demostración con permisos y CORS del POS."""

import pytest
from django.conf import settings
from django.contrib.auth import get_user_model

from core.management.commands.setup_demo_data import Command
from core.models import GroupProfile

User = get_user_model()


@pytest.mark.django_db
def test_demo_users_get_their_role_permissions():
    Command()._create_all_users()

    for username in ("gerente", "operador", "bodega", "ventas", "diseno"):
        user = User.objects.get(username=username)
        assert user.groups.filter(profile__kind=GroupProfile.ROLE).exists(), (
            f"{username} no tiene un rol"
        )
        assert user.get_all_permissions(), f"{username} quedó sin permisos"


@pytest.mark.django_db
def test_sales_team_does_not_shadow_the_sales_role():
    Command()._create_all_users()

    assert GroupProfile.objects.get(group__name="Ventas").kind == GroupProfile.ROLE
    assert GroupProfile.objects.get(group__name="Equipo Ventas").kind == GroupProfile.TEAM


def test_cors_allows_the_headers_the_frontend_sends():
    allowed = {h.lower() for h in settings.CORS_ALLOW_HEADERS}
    assert {
        "idempotency-key",
        "x-pos-operator-pass",
        "x-pos-external-reason",
        "x-pos-document-context",
    } <= allowed

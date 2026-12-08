"""Retiro de ``treasury.close_possession`` (ADR-0194, #576): cerrar caja es por autoría."""

import importlib

import pytest
from django.apps import apps
from django.contrib.auth.models import Group, Permission
from django.contrib.contenttypes.models import ContentType

from core.rbac.catalog import permission_catalog
from treasury.models import POSSession

CODE = "treasury.close_possession"


def test_permission_is_not_in_the_catalog():
    # Los paquetes se expanden contra el catálogo: fuera de él, ningún rol puede traerlo.
    assert CODE not in permission_catalog()


@pytest.mark.django_db
def test_migration_removes_permission_and_references_from_roles():
    permission, _ = Permission.objects.get_or_create(
        codename="close_possession",
        content_type=ContentType.objects.get_for_model(POSSession),
        defaults={"name": "Puede cerrar sesión de caja"},
    )
    group = Group.objects.create(name="Cajas")
    group.permissions.add(permission)
    profile = group.profile
    profile.extra_permissions = [CODE, "treasury.view_possession"]
    profile.excluded_permissions = [CODE]
    profile.save()

    migration = importlib.import_module("core.migrations.0024_retire_close_possession")
    migration.retire_permission(apps, None)

    profile.refresh_from_db()
    assert profile.extra_permissions == ["treasury.view_possession"]
    assert profile.excluded_permissions == []
    assert not Permission.objects.filter(codename="close_possession").exists()
    assert group.permissions.count() == 0

"""
Issue #474: el permiso por defecto no puede conceder acceso cuando no consigue comprobarlo.
"""

import pytest
from rest_framework.request import Request
from rest_framework.routers import APIRootView
from rest_framework.test import APIClient, APIRequestFactory

from core.api.permissions import StandardizedModelPermissions
from core.tests.rbac_factories import make_user


def _check(view, user, method="get"):
    request = Request(getattr(APIRequestFactory(), method)("/api/x/"))
    request.user = user
    return StandardizedModelPermissions().has_permission(request, view)


class _BrokenQueryset:
    action = "list"

    def get_queryset(self):
        raise RuntimeError("get_queryset roto")


class _NoneQueryset:
    action = "list"

    def get_queryset(self):
        return None


class _Modelless:
    action = "create"


class _ModellessReviewed:
    action = "summary"
    action_permissions = {"summary": None}


@pytest.mark.django_db
def test_failing_queryset_does_not_grant_access():
    with pytest.raises(RuntimeError, match="get_queryset roto"):
        _check(_BrokenQueryset(), make_user("nobody"))


@pytest.mark.django_db
def test_none_queryset_does_not_grant_access():
    with pytest.raises(AssertionError):
        _check(_NoneQueryset(), make_user("nobody"))


@pytest.mark.django_db
@pytest.mark.parametrize("method", ["get", "post", "delete"])
def test_modelless_view_without_declaration_is_denied(method):
    assert _check(_Modelless(), make_user("nobody"), method) is False


@pytest.mark.django_db
def test_modelless_action_declared_as_authenticated_only_is_allowed():
    assert _check(_ModellessReviewed(), make_user("nobody")) is True


@pytest.mark.django_db
def test_router_api_root_stays_open_to_authenticated_users():
    assert _check(APIRootView(), make_user("nobody")) is True


@pytest.mark.django_db
@pytest.mark.parametrize(
    "method, url",
    [
        ("get", "/api/core/server-time/"),
        ("get", "/api/core/status/"),
        ("get", "/api/core/entity-prefixes/"),
        ("get", "/api/core/entity-config/"),
        ("post", "/api/logout/"),
        ("get", "/api/sales/pricing/effective-sale-price/"),
    ],
)
def test_authenticated_only_endpoints_keep_working_and_reject_anonymous(method, url):
    anonymous = getattr(APIClient(), method)(url)
    assert anonymous.status_code in (401, 403)

    client = APIClient()
    client.force_authenticate(make_user("nobody"))
    assert getattr(client, method)(url).status_code not in (401, 403, 404)

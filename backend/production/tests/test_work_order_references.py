"""Referencias en una OT: archivos de Nextcloud y entidades del ERP, sin subir nada (ADR-0227)."""

from unittest.mock import MagicMock, patch

import pytest
from django.contrib.auth.models import Permission
from rest_framework.test import APIClient

from core.models import Attachment, NextcloudSettings, User

pytestmark = pytest.mark.django_db


def _client(*codenames: str) -> tuple[APIClient, User]:
    user = User.objects.create_user(username=f"u{len(codenames)}{id(codenames)}", password="x")
    user.user_permissions.add(*Permission.objects.filter(codename__in=codenames))
    api = APIClient()
    api.force_authenticate(User.objects.get(pk=user.pk))
    return api, user


def _remote(file_id=12):
    client = MagicMock()
    entry = MagicMock(file_id=file_id, is_dir=False, size=2048, mime_type="application/pdf")
    entry.name = "arte.cdr"
    client.stat.return_value = entry
    return client


@pytest.fixture
def nextcloud_on():
    row = NextcloudSettings.get_solo()
    row.enabled, row.base_url, row.username = True, "http://nc.test", "erp"
    row.set_app_password("pw")
    row.save()


def _url(work_order) -> str:
    return f"/api/production/orders/{work_order.pk}/add_references/"


def test_attaches_a_nextcloud_file_to_the_work_order(work_order_factory, nextcloud_on):
    wo = work_order_factory()
    api, _ = _client("change_workorder", "view_workorder")
    with patch("core.services.attachments.NextcloudClient.from_settings", return_value=_remote()):
        res = api.post(_url(wo), {"nextcloud_refs": ["12:/Trabajos/arte.cdr"]}, format="json")
    assert res.status_code == 200, res.content
    [att] = Attachment.objects.filter(object_id=wo.pk)
    assert att.kind == Attachment.Kind.NEXTCLOUD and att.remote_file_id == 12
    assert [a["kind"] for a in res.data["attachments"]] == ["NEXTCLOUD"]


def test_requires_change_permission(work_order_factory, nextcloud_on):
    wo = work_order_factory()
    api, _ = _client("view_workorder")
    res = api.post(_url(wo), {"nextcloud_refs": ["12:/a.cdr"]}, format="json")
    assert res.status_code == 403


def test_rejects_empty_payload_and_bad_format(work_order_factory):
    wo = work_order_factory()
    api, _ = _client("change_workorder", "view_workorder")
    assert api.post(_url(wo), {}, format="json").status_code == 400
    assert api.post(_url(wo), {"nextcloud_refs": ["nope"]}, format="json").status_code == 400


def test_all_or_nothing_when_one_reference_fails(work_order_factory, nextcloud_on):
    wo = work_order_factory()
    api, _ = _client("change_workorder", "view_workorder")
    with patch("core.services.attachments.NextcloudClient.from_settings", return_value=_remote(99)):
        res = api.post(_url(wo), {"nextcloud_refs": ["12:/a.cdr"]}, format="json")
    assert res.status_code == 400
    assert not Attachment.objects.filter(object_id=wo.pk).exists()


def test_a_reference_can_be_removed_like_any_attachment(work_order_factory, nextcloud_on):
    wo = work_order_factory()
    api, _ = _client("change_workorder", "view_workorder")
    with patch("core.services.attachments.NextcloudClient.from_settings", return_value=_remote()):
        api.post(_url(wo), {"nextcloud_refs": ["12:/a.cdr"]}, format="json")
    att = Attachment.objects.get(object_id=wo.pk)
    res = api.post(
        f"/api/production/orders/{wo.pk}/remove_attachment/",
        {"attachment_id": att.pk},
        format="json",
    )
    assert res.status_code == 200 and not Attachment.objects.filter(pk=att.pk).exists()

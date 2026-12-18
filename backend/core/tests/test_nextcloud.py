"""Integración con Nextcloud (ADR-0227): configuración, explorador y adjuntos por referencia."""

from unittest.mock import MagicMock, patch

import pytest
from django.contrib.auth.models import Permission
from rest_framework.exceptions import ValidationError
from rest_framework.test import APIClient

from core.integrations.nextcloud_client import NextcloudClient, NextcloudError, normalize_path
from core.models import Attachment, NextcloudSettings, User
from core.services.attachments import (
    NextcloudRef,
    attach,
    parse_nextcloud_ref,
)

pytestmark = pytest.mark.django_db

PASSWORD = "w94G2-test-only-secret"


def _multistatus(*items: tuple[str, str | None, int | None, bool]) -> bytes:
    body = "".join(
        f"""<d:response><d:href>{href}</d:href><d:propstat><d:prop>
        <oc:fileid>{fid or ""}</oc:fileid>
        {"<d:getcontentlength>%d</d:getcontentlength>" % size if size is not None else ""}
        <d:resourcetype>{"<d:collection/>" if is_dir else ""}</d:resourcetype>
        <d:getlastmodified>Mon, 14 Dec 2026 10:00:00 GMT</d:getlastmodified>
        </d:prop></d:propstat></d:response>"""
        for href, fid, size, is_dir in items
    )
    return (
        '<?xml version="1.0"?><d:multistatus xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns">'
        f"{body}</d:multistatus>"
    ).encode()


def _response(status: int = 207, content: bytes = b""):
    r = MagicMock()
    r.status_code = status
    r.content = content
    return r


ROOT = "/remote.php/dav/files/erp/"
LISTING = _multistatus(
    (ROOT + "Trabajos/", "10", None, True),
    (ROOT + "Trabajos/b.pdf", "12", 2048, False),
    (ROOT + "Trabajos/a%20dir/", "11", None, True),
)


@pytest.fixture
def settings_row():
    row = NextcloudSettings.get_solo()
    row.enabled = True
    row.base_url = "http://nc.test:8080"
    row.username = "erp"
    row.set_app_password(PASSWORD)
    row.save()
    return row


@pytest.fixture
def user():
    return User.objects.create_user(username="ana", password="x")


def _grant(user: User, *codenames: str) -> User:
    user.user_permissions.add(*Permission.objects.filter(codename__in=codenames))
    return User.objects.get(pk=user.pk)


def _api(user: User) -> APIClient:
    client = APIClient()
    client.force_authenticate(user)
    return client


class TestPath:
    def test_rejects_parent_traversal(self):
        with pytest.raises(NextcloudError):
            normalize_path("/a/../../etc")

    def test_normalizes(self):
        assert normalize_path("a//b/./c/") == "/a/b/c"
        assert normalize_path("") == "/"


class TestClient:
    def test_list_orders_folders_first_and_hides_the_folder_itself(self):
        with patch("requests.request", return_value=_response(content=LISTING)) as req:
            entries = NextcloudClient("http://nc.test", "erp", "pw").list("/Trabajos")
        assert [e.name for e in entries] == ["a dir", "b.pdf"]
        assert entries[1].file_id == 12 and entries[1].size == 2048 and not entries[1].is_dir
        assert req.call_args.kwargs["allow_redirects"] is False

    def test_root_path_confines_the_browse(self):
        with patch("requests.request", return_value=_response(content=LISTING)) as req:
            NextcloudClient("http://nc.test", "erp", "pw", "/Trabajos").list("/sub")
        assert req.call_args.args[1].endswith("/files/erp/Trabajos/sub")

    def test_listing_paths_are_relative_to_the_root(self):
        xml = _multistatus(
            (ROOT + "Trabajos/", "10", None, True), (ROOT + "Trabajos/x.pdf", "9", 5, False)
        )
        with patch("requests.request", return_value=_response(content=xml)):
            entries = NextcloudClient("http://nc.test", "erp", "pw", "/Trabajos").list("/")
        assert [e.path for e in entries] == ["/x.pdf"]

    @pytest.mark.parametrize("code", [401, 404, 500])
    def test_errors_never_leak_credentials(self, code):
        with patch("requests.request", return_value=_response(code)):
            with pytest.raises(NextcloudError) as exc:
                NextcloudClient("http://nc.test", "erp", PASSWORD).list("/")
        assert PASSWORD not in str(exc.value)

    def test_rejects_non_http_url(self):
        with pytest.raises(NextcloudError):
            NextcloudClient("file:///etc", "erp", "pw")


class TestSettingsApi:
    URL = "/api/core/nextcloud-settings/current/"

    def test_password_is_write_only_and_stored_encrypted(self, user):
        admin = _grant(user, "view_nextcloudsettings", "change_nextcloudsettings")
        res = _api(admin).patch(
            self.URL,
            {
                "enabled": True,
                "base_url": "http://nc.test:8080",
                "username": "erp",
                "app_password": PASSWORD,
            },
            format="json",
        )
        assert res.status_code == 200, res.content
        assert "app_password" not in res.data and res.data["has_app_password"] is True
        row = NextcloudSettings.objects.get()
        assert PASSWORD not in row.app_password_encrypted
        assert row.get_app_password() == PASSWORD
        assert PASSWORD not in _api(admin).get(self.URL).content.decode()

    def test_cannot_enable_without_credentials(self, user):
        admin = _grant(user, "view_nextcloudsettings", "change_nextcloudsettings")
        res = _api(admin).patch(self.URL, {"enabled": True}, format="json")
        assert res.status_code == 400

    def test_public_url_is_saved_and_must_be_a_url(self, user):
        admin = _grant(user, "view_nextcloudsettings", "change_nextcloudsettings")
        ok = _api(admin).patch(
            self.URL, {"public_url": "http://192.168.1.135:30027"}, format="json"
        )
        assert ok.status_code == 200 and ok.data["public_url"] == "http://192.168.1.135:30027"
        bad = _api(admin).patch(self.URL, {"public_url": "no es una url"}, format="json")
        assert bad.status_code == 400

    def test_root_path_rejects_traversal(self, user):
        admin = _grant(user, "view_nextcloudsettings", "change_nextcloudsettings")
        res = _api(admin).patch(self.URL, {"root_path": "/a/../b"}, format="json")
        assert res.status_code == 400

    def test_user_without_permission_is_denied(self, user):
        assert _api(user).get(self.URL).status_code == 403
        assert _api(user).patch(self.URL, {"enabled": False}, format="json").status_code == 403

    def test_test_action_reports_failure_without_secret(self, user, settings_row):
        admin = _grant(user, "change_nextcloudsettings")
        with patch("requests.request", return_value=_response(401)):
            res = _api(admin).post("/api/core/nextcloud-settings/test/")
        assert res.data["ok"] is False and PASSWORD not in str(res.data)

    def test_test_action_requires_change_permission(self, user, settings_row):
        assert _api(user).post("/api/core/nextcloud-settings/test/").status_code == 403


class TestBrowseApi:
    def test_any_authenticated_user_can_browse(self, user, settings_row):
        with patch("requests.request", return_value=_response(content=LISTING)):
            res = _api(user).get("/api/core/nextcloud-settings/browse/", {"path": "/Trabajos"})
        assert res.status_code == 200
        assert [e["name"] for e in res.data["entries"]] == ["a dir", "b.pdf"]

    def test_browse_when_disabled_is_400(self, user):
        res = _api(user).get("/api/core/nextcloud-settings/browse/")
        assert res.status_code == 400

    def test_traversal_is_400(self, user, settings_row):
        res = _api(user).get("/api/core/nextcloud-settings/browse/", {"path": "/../x"})
        assert res.status_code == 400

    def test_account_scope_ignores_the_saved_root_and_needs_permission(self, user, settings_row):
        settings_row.root_path = "/Trabajos"
        settings_row.save()
        url = "/api/core/nextcloud-settings/browse/"
        assert _api(user).get(url, {"scope": "account"}).status_code == 403
        admin = _grant(user, "change_nextcloudsettings")
        with patch("requests.request", return_value=_response(content=LISTING)) as req:
            res = _api(admin).get(url, {"scope": "account", "path": "/"})
        assert res.status_code == 200
        assert req.call_args.args[1] == "http://nc.test:8080/remote.php/dav/files/erp/"

    @pytest.mark.parametrize(
        ("status", "hint"), [(400, "trusted_domains"), (403, "permisos"), (503, "base de datos")]
    )
    def test_unexpected_status_explains_what_to_check(self, user, settings_row, status, hint):
        with patch("requests.request", return_value=_response(status)):
            res = _api(user).get("/api/core/nextcloud-settings/browse/")
        assert res.status_code == 400 and hint in res.data["detail"]

    def test_status_exposes_no_credentials(self, user, settings_row):
        res = _api(user).get("/api/core/nextcloud-settings/status/")
        assert res.data == {"enabled": True, "base_url": "http://nc.test:8080"}

    def test_links_use_the_public_address_when_set(self, user, settings_row):
        settings_row.public_url = "http://192.168.1.135:30027/"
        settings_row.save()
        res = _api(user).get("/api/core/nextcloud-settings/status/")
        assert res.data == {"enabled": True, "base_url": "http://192.168.1.135:30027"}

    def test_the_server_keeps_using_the_server_address(self, user, settings_row):
        settings_row.public_url = "http://192.168.1.135:30027"
        settings_row.save()
        with patch("requests.request", return_value=_response(content=LISTING)) as req:
            _api(user).get("/api/core/nextcloud-settings/browse/", {"path": "/"})
        assert req.call_args.args[1].startswith("http://nc.test:8080/")

    def test_requires_authentication(self):
        assert APIClient().get("/api/core/nextcloud-settings/browse/").status_code in (401, 403)


class TestAttach:
    def _owner(self, user):
        from workflow.models import Comment

        return Comment.objects.create(content_type_id=1, object_id=1, user=user, text="x")

    def _client(self, file_id=12, is_dir=False):
        c = MagicMock()
        entry = MagicMock(file_id=file_id, is_dir=is_dir, size=2048, mime_type="application/pdf")
        entry.name = "b.pdf"
        c.stat.return_value = entry
        return c

    def test_parse_ref(self):
        assert parse_nextcloud_ref("12:/a/b:c.pdf") == NextcloudRef(12, "/a/b:c.pdf")
        for bad in ("x:/a", "12:a", "12", ""):
            with pytest.raises(ValidationError):
                parse_nextcloud_ref(bad)

    def test_creates_reference_without_copying(self, user, settings_row):
        owner = self._owner(user)
        with patch(
            "core.services.attachments.NextcloudClient.from_settings", return_value=self._client()
        ):
            [att] = attach(owner, user, nextcloud_refs=[NextcloudRef(12, "/Trabajos/b.pdf")])
        assert att.kind == Attachment.Kind.NEXTCLOUD and not att.file
        assert (att.remote_file_id, att.remote_path, att.original_filename) == (
            12,
            "/Trabajos/b.pdf",
            "b.pdf",
        )

    def test_rejects_when_id_does_not_match_path(self, user, settings_row):
        owner = self._owner(user)
        with patch(
            "core.services.attachments.NextcloudClient.from_settings",
            return_value=self._client(file_id=99),
        ):
            with pytest.raises(ValidationError):
                attach(owner, user, nextcloud_refs=[NextcloudRef(12, "/x.pdf")])

    def test_rejects_directory_and_duplicates(self, user, settings_row):
        owner = self._owner(user)
        with patch(
            "core.services.attachments.NextcloudClient.from_settings",
            return_value=self._client(is_dir=True),
        ):
            with pytest.raises(ValidationError):
                attach(owner, user, nextcloud_refs=[NextcloudRef(12, "/d")])
        with patch(
            "core.services.attachments.NextcloudClient.from_settings", return_value=self._client()
        ):
            attach(owner, user, nextcloud_refs=[NextcloudRef(12, "/b.pdf")])
            with pytest.raises(ValidationError):
                attach(owner, user, nextcloud_refs=[NextcloudRef(12, "/b.pdf")])

    def test_rejects_when_integration_is_off(self, user):
        owner = self._owner(user)
        with pytest.raises(ValidationError):
            attach(owner, user, nextcloud_refs=[NextcloudRef(12, "/b.pdf")])

    def test_db_constraint_requires_remote_id(self, user):
        from django.db import IntegrityError, transaction

        owner = self._owner(user)
        with pytest.raises(IntegrityError), transaction.atomic():
            Attachment.objects.create(
                kind=Attachment.Kind.NEXTCLOUD, content_object=owner, original_filename="x"
            )

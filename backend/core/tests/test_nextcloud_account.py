"""Conexión de cada persona con su Nextcloud y apertura local (ADR-0228)."""

import json
from unittest.mock import MagicMock, patch

import pytest
from rest_framework.test import APIClient

from core.integrations.nextcloud_user import (
    NextcloudUserClient,
    poll_login_flow,
    start_login_flow,
)
from core.models import NextcloudSettings, User, UserNextcloudAccount

pytestmark = pytest.mark.django_db

SERVER = "http://nc.test:8080"
PUBLIC = "http://192.168.1.135:30027"
APP_PASSWORD = "user-app-password-secret"
ACCOUNT = "/api/core/nextcloud-account/"
LISTING = (
    '<?xml version="1.0"?><d:multistatus xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns">'
    "<d:response><d:href>/remote.php/dav/files/ana/Trabajos/</d:href><d:propstat><d:prop>"
    "<oc:fileid>10</oc:fileid></d:prop></d:propstat></d:response>"
    "<d:response><d:href>/remote.php/dav/files/ana/Trabajos/nuevo%20nombre.pdf</d:href>"
    "<d:propstat><d:prop><oc:fileid>12</oc:fileid></d:prop></d:propstat></d:response>"
    "</d:multistatus>"
).encode()


def _resp(status=200, body=None, content=b"", headers=None):
    r = MagicMock()
    r.status_code = status
    r.headers = headers or {}
    r.content = content
    r.json.return_value = body
    return r


@pytest.fixture
def user():
    return User.objects.create_user(username="ana", password="x")


@pytest.fixture
def api(user):
    client = APIClient()
    client.force_authenticate(user)
    return client


@pytest.fixture
def nextcloud_on():
    row = NextcloudSettings.get_solo()
    row.enabled, row.base_url, row.public_url, row.username = True, SERVER, PUBLIC, "erp"
    row.set_app_password("service-pw")
    row.save()


@pytest.fixture
def connected(user, nextcloud_on):
    account = UserNextcloudAccount(user=user, login_name="ana")
    account.set_app_password(APP_PASSWORD)
    account.save()
    return account


def _flow_ok(endpoint=f"{SERVER}/index.php/login/v2/poll"):
    return _resp(
        200,
        {
            "login": f"{SERVER}/login/v2/flow/abc",
            "poll": {"endpoint": endpoint, "token": "poll-tok"},
        },
    )


def _dav(responses):
    """``requests.request`` simulado: elige la respuesta por método y ruta."""

    def fake(method, url, **kwargs):
        for (m, fragment), response in responses.items():
            if m == method and fragment in url:
                return response
        raise AssertionError(f"llamada inesperada: {method} {url}")

    return fake


HAPPY = {
    ("GET", "/f/12"): _resp(
        303, headers={"Location": "/apps/files/files/12?dir=/Trabajos&openfile=true"}
    ),
    ("PROPFIND", "/remote.php/dav/files/ana/Trabajos"): _resp(207, content=LISTING),
    ("POST", "openlocaleditor"): _resp(200, {"ocs": {"data": {"token": "TOK123"}}}),
}


class TestConnect:
    def test_requires_authentication(self):
        assert APIClient().get(f"{ACCOUNT}current/").status_code in (401, 403)

    def test_integration_must_be_active(self, api):
        assert api.post(f"{ACCOUNT}connect/").status_code == 400

    def test_flow_end_to_end_stores_the_password_encrypted(self, api, user, nextcloud_on):
        with patch("requests.post", return_value=_flow_ok()):
            res = api.post(f"{ACCOUNT}connect/")
        assert res.status_code == 200 and res.data["login_url"].endswith("/login/v2/flow/abc")
        with patch("requests.post", return_value=_resp(404)):
            assert api.post(f"{ACCOUNT}poll/").data == {"status": "pending"}
        granted = _resp(200, {"server": SERVER, "loginName": "ana", "appPassword": APP_PASSWORD})
        with patch("requests.post", return_value=granted):
            assert api.post(f"{ACCOUNT}poll/").data == {"status": "connected"}
        row = UserNextcloudAccount.objects.get(user=user)
        assert row.login_name == "ana" and APP_PASSWORD not in row.app_password_encrypted
        assert row.get_app_password() == APP_PASSWORD
        shown = api.get(f"{ACCOUNT}current/")
        assert shown.data["connected"] is True and APP_PASSWORD not in shown.content.decode()

    def test_poll_without_a_flow_in_progress_is_400(self, api, nextcloud_on):
        assert api.post(f"{ACCOUNT}poll/").status_code == 400

    def test_a_poll_endpoint_on_another_origin_is_refused(self, api, nextcloud_on):
        with patch("requests.post", return_value=_flow_ok("http://evil.test/poll")):
            res = api.post(f"{ACCOUNT}connect/")
        assert res.status_code == 400

    def test_reconnecting_replaces_the_previous_credential(self, api, user, connected):
        with patch("requests.post", return_value=_flow_ok()):
            api.post(f"{ACCOUNT}connect/")
        granted = _resp(200, {"server": SERVER, "loginName": "ana2", "appPassword": "nuevo"})
        with patch("requests.post", return_value=granted):
            api.post(f"{ACCOUNT}poll/")
        assert UserNextcloudAccount.objects.filter(user=user).count() == 1
        assert UserNextcloudAccount.objects.get(user=user).login_name == "ana2"


class TestDisconnect:
    def test_removes_the_credential_and_revokes_it_in_nextcloud(self, api, user, connected):
        with patch("requests.request", return_value=_resp(200)) as req:
            res = api.post(f"{ACCOUNT}disconnect/")
        assert (
            res.status_code == 204 and not UserNextcloudAccount.objects.filter(user=user).exists()
        )
        assert req.call_args.args[0] == "DELETE" and "apppassword" in req.call_args.args[1]

    def test_removes_it_even_if_revoking_fails(self, api, user, connected):
        import requests

        with patch("requests.request", side_effect=requests.ConnectionError("down")):
            assert api.post(f"{ACCOUNT}disconnect/").status_code == 204
        assert not UserNextcloudAccount.objects.filter(user=user).exists()

    def test_disconnecting_without_a_connection_is_a_no_op(self, api, nextcloud_on):
        assert api.post(f"{ACCOUNT}disconnect/").status_code == 204


class TestOpenLocal:
    def test_not_connected_only_gives_the_web_link_with_the_public_address(self, api, nextcloud_on):
        res = api.post(f"{ACCOUNT}open-local/", {"file_id": 12}, format="json")
        assert res.data == {
            "web_url": f"{PUBLIC}/f/12",
            "local_url": None,
            "reason": "not_connected",
        }

    def test_connected_gets_a_local_link_with_the_users_own_path(self, api, user, connected):
        with patch("requests.request", side_effect=_dav(HAPPY)):
            res = api.post(f"{ACCOUNT}open-local/", {"file_id": 12}, format="json")
        assert res.status_code == 200 and res.data["reason"] is None
        assert res.data["local_url"] == (
            "nc://open/ana@192.168.1.135:30027/Trabajos/nuevo%20nombre.pdf?token=TOK123"
        )
        assert res.data["web_url"] == f"{PUBLIC}/f/12"
        assert UserNextcloudAccount.objects.get(user=user).last_used_at is not None

    def test_calls_go_to_the_server_address_not_the_public_one(self, api, connected):
        with patch("requests.request", side_effect=_dav(HAPPY)) as req:
            api.post(f"{ACCOUNT}open-local/", {"file_id": 12}, format="json")
        assert all(call.args[1].startswith(SERVER) for call in req.call_args_list)

    def test_a_revoked_credential_is_dropped_and_falls_back_to_web(self, api, user, connected):
        with patch("requests.request", return_value=_resp(401)):
            res = api.post(f"{ACCOUNT}open-local/", {"file_id": 12}, format="json")
        assert res.data["reason"] == "revoked" and res.data["local_url"] is None
        assert not UserNextcloudAccount.objects.filter(user=user).exists()

    def test_a_file_not_shared_with_the_person_falls_back_to_web(self, api, user, connected):
        with patch("requests.request", return_value=_resp(404)):
            res = api.post(f"{ACCOUNT}open-local/", {"file_id": 12}, format="json")
        assert res.data["reason"] == "no_access" and res.data["local_url"] is None
        assert UserNextcloudAccount.objects.filter(user=user).exists()

    def test_nextcloud_down_falls_back_to_web(self, api, connected):
        import requests

        with patch("requests.request", side_effect=requests.ConnectionError("down")):
            res = api.post(f"{ACCOUNT}open-local/", {"file_id": 12}, format="json")
        assert res.data["reason"] == "error" and res.data["web_url"].endswith("/f/12")

    def test_never_leaks_credentials_or_stores_the_token(self, api, connected):
        with patch("requests.request", side_effect=_dav(HAPPY)):
            res = api.post(f"{ACCOUNT}open-local/", {"file_id": 12}, format="json")
        assert APP_PASSWORD not in json.dumps(res.data, default=str)
        connected.refresh_from_db()
        assert "TOK123" not in connected.app_password_encrypted

    def test_each_person_uses_only_their_own_connection(self, user, connected):
        other = User.objects.create_user(username="bea", password="x")
        client = APIClient()
        client.force_authenticate(other)
        res = client.post(f"{ACCOUNT}open-local/", {"file_id": 12}, format="json")
        assert res.data["reason"] == "not_connected"

    def test_rejects_a_bad_file_id(self, api, nextcloud_on):
        assert api.post(f"{ACCOUNT}open-local/", {"file_id": "x"}, format="json").status_code == 400
        assert api.post(f"{ACCOUNT}open-local/", {}, format="json").status_code == 400


class TestClientFunctions:
    def test_start_flow_rejects_a_foreign_poll_endpoint(self):
        from core.integrations.nextcloud_client import NextcloudError

        with patch("requests.post", return_value=_flow_ok("http://evil.test/poll")):
            with pytest.raises(NextcloudError):
                start_login_flow(SERVER)

    def test_poll_refuses_a_foreign_endpoint(self):
        from core.integrations.nextcloud_client import NextcloudError

        with pytest.raises(NextcloudError):
            poll_login_flow("http://evil.test/poll", "t", SERVER)

    def test_resolution_survives_a_rename(self):
        with patch("requests.request", side_effect=_dav(HAPPY)):
            path = NextcloudUserClient(SERVER, "ana", "pw").resolve_path(12)
        assert path == "/Trabajos/nuevo nombre.pdf"

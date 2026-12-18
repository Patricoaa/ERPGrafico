"""Nextcloud como una persona (ADR-0228): Login Flow v2, ruta propia del archivo y token ``nc://``.

La cuenta de servicio de ``nextcloud_client`` solo explora y adjunta. Aquí se usa la credencial de
cada persona, que se guarda cifrada. Ningún mensaje de error incluye credenciales ni tokens.
"""

from __future__ import annotations

import posixpath
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from urllib.parse import parse_qs, quote, unquote, urlparse

import requests

from core.integrations.nextcloud_client import (
    NextcloudError,
    http_error_message,
    normalize_path,
)

_NS = {"d": "DAV:", "oc": "http://owncloud.org/ns"}
_TIMEOUT = (5, 15)
_UA = {"User-Agent": "ERPGrafico"}
_PROPFIND_ID = (
    '<?xml version="1.0"?><d:propfind xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns">'
    "<d:prop><oc:fileid/></d:prop></d:propfind>"
)


class NextcloudRevoked(NextcloudError):
    """Nextcloud rechazó la credencial de la persona: la revocó o ya no existe."""


class NextcloudNoAccess(NextcloudError):
    """La persona no ve el archivo en su cuenta."""


@dataclass(frozen=True)
class LoginFlow:
    login_url: str
    poll_endpoint: str
    poll_token: str


@dataclass(frozen=True)
class Granted:
    server: str
    login_name: str
    app_password: str


def _origin(url: str) -> tuple[str, str]:
    parsed = urlparse(url)
    return parsed.scheme, parsed.netloc


def start_login_flow(base_url: str) -> LoginFlow:
    """Inicia el Login Flow v2. La persona abre ``login_url`` y concede el acceso."""
    try:
        resp = requests.post(
            f"{base_url.rstrip('/')}/index.php/login/v2",
            headers=_UA,
            timeout=_TIMEOUT,
            allow_redirects=False,
        )
        data = resp.json()
        flow = LoginFlow(data["login"], data["poll"]["endpoint"], data["poll"]["token"])
    except (requests.RequestException, ValueError, KeyError, TypeError) as exc:
        raise NextcloudError("No se pudo iniciar la conexión con Nextcloud.") from exc
    # El endpoint viene de la respuesta del servidor: no se sigue si apunta a otro origen.
    if _origin(flow.poll_endpoint) != _origin(base_url):
        raise NextcloudError("Nextcloud respondió con una dirección inesperada.")
    return flow


def poll_login_flow(endpoint: str, token: str, base_url: str) -> Granted | None:
    """``None`` mientras la persona no concede el acceso; las credenciales cuando lo concede."""
    if _origin(endpoint) != _origin(base_url):
        raise NextcloudError("Nextcloud respondió con una dirección inesperada.")
    try:
        resp = requests.post(
            endpoint, data={"token": token}, headers=_UA, timeout=_TIMEOUT, allow_redirects=False
        )
    except requests.RequestException as exc:
        raise NextcloudError("No se pudo consultar la conexión con Nextcloud.") from exc
    if resp.status_code == 404:
        return None
    if resp.status_code != 200:
        raise NextcloudError(http_error_message(resp.status_code))
    try:
        data = resp.json()
        return Granted(data["server"], data["loginName"], data["appPassword"])
    except (ValueError, KeyError, TypeError) as exc:
        raise NextcloudError("Respuesta inesperada de Nextcloud.") from exc


class NextcloudUserClient:
    """Las llamadas de una persona, con su usuario y su contraseña de aplicación."""

    def __init__(self, base_url: str, login_name: str, app_password: str):
        self._base = base_url.rstrip("/")
        self._user = login_name
        self._auth = (login_name, app_password)

    def _request(self, method: str, url: str, **kwargs) -> requests.Response:
        try:
            resp = requests.request(
                method,
                url,
                auth=self._auth,
                headers={**_UA, **kwargs.pop("headers", {})},
                timeout=_TIMEOUT,
                allow_redirects=False,
                **kwargs,
            )
        except requests.RequestException as exc:
            raise NextcloudError("No se pudo conectar con Nextcloud.") from exc
        if resp.status_code == 401:
            raise NextcloudRevoked("Tu conexión con Nextcloud ya no es válida.")
        return resp

    def resolve_path(self, file_id: int) -> str:
        """Ruta del archivo **en la cuenta de la persona**, a partir de su ``fileid``.

        ``/f/<fileid>`` redirige a la carpeta en su cuenta; el nombre actual sale de listar esa
        carpeta y buscar el ``fileid``, así que sobrevive a renombrar el archivo.
        """
        resp = self._request("GET", f"{self._base}/f/{int(file_id)}")
        location = resp.headers.get("Location", "")
        if resp.status_code != 303 or "dir=" not in location:
            raise NextcloudNoAccess("No tienes acceso a ese archivo en tu Nextcloud.")
        folder = normalize_path(unquote(parse_qs(urlparse(location).query)["dir"][0]))
        listing = self._request(
            "PROPFIND",
            f"{self._base}/remote.php/dav/files/{quote(self._user)}{quote(folder)}",
            data=_PROPFIND_ID.encode(),
            headers={"Depth": "1", "Content-Type": "application/xml"},
        )
        if listing.status_code != 207:
            raise NextcloudNoAccess("No tienes acceso a ese archivo en tu Nextcloud.")
        try:
            nodes = ET.fromstring(listing.content).findall("d:response", _NS)  # noqa: S314
        except ET.ParseError as exc:
            raise NextcloudError("Respuesta inesperada de Nextcloud.") from exc
        for node in nodes:
            if node.findtext("d:propstat/d:prop/oc:fileid", namespaces=_NS) == str(file_id):
                name = unquote(node.findtext("d:href", default="", namespaces=_NS)).rstrip("/")
                return normalize_path(posixpath.join(folder, posixpath.basename(name)))
        raise NextcloudNoAccess("No tienes acceso a ese archivo en tu Nextcloud.")

    def open_local_token(self, path: str) -> str:
        """Token de ``openlocaleditor`` para ``path``. Dura unos minutos y no se guarda."""
        resp = self._request(
            "POST",
            f"{self._base}/ocs/v2.php/apps/files/api/v1/openlocaleditor?format=json",
            data={"path": path},
            headers={"OCS-APIRequest": "true", "Accept": "application/json"},
        )
        try:
            return resp.json()["ocs"]["data"]["token"] if resp.status_code == 200 else ""
        except (ValueError, KeyError, TypeError) as exc:
            raise NextcloudError("Respuesta inesperada de Nextcloud.") from exc

    def revoke(self) -> None:
        """Borra esta contraseña de aplicación en Nextcloud. Mejor esfuerzo."""
        try:
            self._request(
                "DELETE",
                f"{self._base}/ocs/v2.php/core/apppassword",
                headers={"OCS-APIRequest": "true"},
            )
        except NextcloudError:
            return

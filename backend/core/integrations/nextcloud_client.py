"""Cliente WebDAV mínimo de Nextcloud (ADR-0227): lista carpetas y comprueba archivos.

Solo lectura. Usa la cuenta de servicio de ``NextcloudSettings``. Ningún mensaje de error
incluye la contraseña ni la cabecera de autenticación.
"""

from __future__ import annotations

import posixpath
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from datetime import datetime
from email.utils import parsedate_to_datetime
from urllib.parse import quote, unquote, urlparse

import requests

_NS = {"d": "DAV:", "oc": "http://owncloud.org/ns"}
_TIMEOUT = (5, 15)  # conexión, lectura
_PROPFIND = (
    '<?xml version="1.0"?><d:propfind xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns"><d:prop>'
    "<oc:fileid/><d:getcontentlength/><d:resourcetype/><d:getlastmodified/><d:getcontenttype/>"
    "</d:prop></d:propfind>"
)


class NextcloudError(Exception):
    """Error mostrable al usuario: nunca contiene credenciales."""


def http_error_message(status: int) -> str:
    """Mensaje accionable para un código HTTP inesperado de Nextcloud (sin credenciales)."""
    if status == 400:
        return (
            "Nextcloud rechazó la petición (400). Suele ocurrir cuando esta dirección no está "
            "en «trusted_domains» de Nextcloud: agrégala allí."
        )
    if status == 403:
        return (
            "Nextcloud denegó el acceso (403). Revisa los permisos de la cuenta de servicio "
            "y las reglas del proxy o del firewall."
        )
    if status >= 500:
        return (
            f"Nextcloud tiene un problema interno ({status}). "
            "Revisa que su base de datos y sus servicios estén activos."
        )
    return f"Nextcloud respondió con un error ({status})."


@dataclass(frozen=True)
class RemoteEntry:
    name: str
    path: str  # relativa a la carpeta raíz configurada, con "/" inicial
    is_dir: bool
    file_id: int | None
    size: int | None
    modified: datetime | None
    mime_type: str | None


def normalize_path(raw: str) -> str:
    """Ruta relativa segura ("/a/b"). Rechaza ``..`` y rutas absolutas hacia afuera de la raíz."""
    parts = [p for p in (raw or "").replace("\\", "/").split("/") if p not in ("", ".")]
    if any(p == ".." for p in parts):
        raise NextcloudError("Ruta no permitida.")
    return "/" + "/".join(parts) if parts else "/"


class NextcloudClient:
    def __init__(self, base_url: str, username: str, password: str, root_path: str = ""):
        scheme = urlparse(base_url).scheme
        if scheme not in ("http", "https") or not urlparse(base_url).netloc:
            raise NextcloudError("La URL de Nextcloud debe empezar con http:// o https://.")
        if not username or not password:
            raise NextcloudError("Faltan el usuario o la contraseña de aplicación.")
        self._base = base_url.rstrip("/")
        self._user = username
        self._auth = (username, password)
        self._root = normalize_path(root_path)

    @classmethod
    def from_settings(cls, settings, *, account_root: bool = False) -> NextcloudClient:
        """``account_root``: ignora la carpeta raíz guardada (para elegir una nueva)."""
        if not settings.enabled:
            raise NextcloudError("La integración con Nextcloud no está activa.")
        return cls(
            settings.base_url,
            settings.username,
            settings.get_app_password(),
            "" if account_root else settings.root_path,
        )

    # ── interno ──────────────────────────────────────────────────────────────

    def _dav_root(self) -> str:
        return f"/remote.php/dav/files/{quote(self._user)}"

    def _url(self, rel_path: str) -> str:
        full = posixpath.normpath(self._root.rstrip("/") + normalize_path(rel_path))
        return f"{self._base}{self._dav_root()}{quote(full)}"

    def _propfind(self, rel_path: str, depth: str) -> list[ET.Element]:
        try:
            resp = requests.request(
                "PROPFIND",
                self._url(rel_path),
                data=_PROPFIND.encode(),
                headers={"Depth": depth, "Content-Type": "application/xml"},
                auth=self._auth,
                timeout=_TIMEOUT,
                allow_redirects=False,
            )
        except requests.RequestException as exc:
            raise NextcloudError("No se pudo conectar con Nextcloud.") from exc
        if resp.status_code == 401:
            raise NextcloudError("Nextcloud rechazó el usuario o la contraseña de aplicación.")
        if resp.status_code == 404:
            raise NextcloudError("La carpeta o el archivo no existe en Nextcloud.")
        if resp.status_code != 207:
            raise NextcloudError(http_error_message(resp.status_code))
        try:
            # Servidor de confianza fijado por un administrador; sin entidades externas.
            return ET.fromstring(resp.content).findall("d:response", _NS)  # noqa: S314
        except ET.ParseError as exc:
            raise NextcloudError("Respuesta inesperada de Nextcloud.") from exc

    def _entry(self, node: ET.Element) -> RemoteEntry:
        href = unquote(node.findtext("d:href", default="", namespaces=_NS))
        prefix = f"/remote.php/dav/files/{self._user}{self._root if self._root != '/' else ''}"
        full = href[href.find(prefix) + len(prefix) :] if prefix in href else href
        path = normalize_path(full)
        props = node.find("d:propstat/d:prop", _NS)
        if props is None:
            raise NextcloudError("Respuesta inesperada de Nextcloud.")
        size = props.findtext("d:getcontentlength", namespaces=_NS)
        fid = props.findtext("oc:fileid", namespaces=_NS)
        modified = props.findtext("d:getlastmodified", namespaces=_NS)
        return RemoteEntry(
            name=posixpath.basename(path.rstrip("/")) or "/",
            path=path,
            is_dir=props.find("d:resourcetype/d:collection", _NS) is not None,
            file_id=int(fid) if fid and fid.isdigit() else None,
            size=int(size) if size and size.isdigit() else None,
            modified=parsedate_to_datetime(modified) if modified else None,
            mime_type=props.findtext("d:getcontenttype", namespaces=_NS) or None,
        )

    # ── API ──────────────────────────────────────────────────────────────────

    def list(self, rel_path: str = "/") -> list[RemoteEntry]:
        """Contenido directo de una carpeta: carpetas primero, luego por nombre."""
        target = normalize_path(rel_path)
        entries = [self._entry(n) for n in self._propfind(target, "1")]
        children = [e for e in entries if e.path.rstrip("/") != target.rstrip("/")]
        return sorted(children, key=lambda e: (not e.is_dir, e.name.lower()))

    def stat(self, rel_path: str) -> RemoteEntry:
        """Un archivo o carpeta: sirve para comprobar que existe y que el ``fileid`` coincide."""
        nodes = self._propfind(rel_path, "0")
        if not nodes:
            raise NextcloudError("La carpeta o el archivo no existe en Nextcloud.")
        return self._entry(nodes[0])

    def test_connection(self) -> int:
        """Lista la raíz y devuelve cuántos elementos ve la cuenta."""
        return len(self.list("/"))

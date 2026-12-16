"""Conexión de cada persona con su Nextcloud y apertura en el cliente local (ADR-0228)."""

from __future__ import annotations

from dataclasses import dataclass
from urllib.parse import quote, urlparse

from django.core.cache import cache
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from core.integrations.nextcloud_client import NextcloudError
from core.integrations.nextcloud_user import (
    NextcloudNoAccess,
    NextcloudRevoked,
    NextcloudUserClient,
    poll_login_flow,
    start_login_flow,
)
from core.models import NextcloudSettings, User, UserNextcloudAccount

_FLOW_TTL = 20 * 60  # el Login Flow v2 caduca a los 20 minutos


def _flow_key(user: User) -> str:
    return f"nextcloud:loginflow:{user.pk}"


def _active_settings() -> NextcloudSettings:
    settings = NextcloudSettings.get_solo()
    if not (settings.enabled and settings.base_url):
        raise ValidationError({"detail": "La integración con Nextcloud no está activa."})
    return settings


def start_connect(user: User) -> str:
    """Inicia el Login Flow v2 y devuelve la URL donde la persona concede el acceso."""
    settings = _active_settings()
    try:
        flow = start_login_flow(settings.base_url)
    except NextcloudError as exc:
        raise ValidationError({"detail": str(exc)}) from exc
    cache.set(_flow_key(user), (flow.poll_endpoint, flow.poll_token), timeout=_FLOW_TTL)
    return flow.login_url


def poll_connect(user: User) -> str:
    """``"connected"`` si la persona ya concedió el acceso, ``"pending"`` si aún no."""
    pending = cache.get(_flow_key(user))
    if pending is None:
        raise ValidationError(
            {"detail": "No hay una conexión en curso o ya caducó. Vuelve a empezar."}
        )
    settings = _active_settings()
    try:
        granted = poll_login_flow(pending[0], pending[1], settings.base_url)
    except NextcloudError as exc:
        cache.delete(_flow_key(user))
        raise ValidationError({"detail": str(exc)}) from exc
    if granted is None:
        return "pending"
    account = UserNextcloudAccount.objects.filter(user=user).first() or UserNextcloudAccount(
        user=user
    )
    account.login_name = granted.login_name
    account.set_app_password(granted.app_password)
    account.last_used_at = None
    account.save()
    cache.delete(_flow_key(user))
    return "connected"


def disconnect(user: User) -> None:
    """Borra la conexión y, si se puede, la contraseña de aplicación en Nextcloud."""
    account = UserNextcloudAccount.objects.filter(user=user).first()
    if account is None:
        return
    settings = NextcloudSettings.get_solo()
    if settings.base_url:
        NextcloudUserClient(
            settings.base_url, account.login_name, account.get_app_password()
        ).revoke()
    account.delete()


@dataclass(frozen=True)
class OpenLinks:
    web_url: str
    local_url: str | None
    reason: str | None  # por qué no hay enlace local: not_connected | revoked | no_access | error


def open_links(user: User, file_id: int) -> OpenLinks:
    """Enlace web siempre; enlace ``nc://`` solo si la persona está conectada y ve el archivo."""
    settings = NextcloudSettings.get_solo()
    if not (settings.enabled and settings.base_url):
        raise ValidationError({"detail": "La integración con Nextcloud no está activa."})
    web_url = f"{settings.links_base_url}/f/{int(file_id)}"
    account = UserNextcloudAccount.objects.filter(user=user).first()
    if account is None:
        return OpenLinks(web_url, None, "not_connected")
    client = NextcloudUserClient(settings.base_url, account.login_name, account.get_app_password())
    try:
        path = client.resolve_path(file_id)
        token = client.open_local_token(path)
    except NextcloudRevoked:
        account.delete()  # la credencial ya no sirve: se pide conectar de nuevo
        return OpenLinks(web_url, None, "revoked")
    except NextcloudNoAccess:
        return OpenLinks(web_url, None, "no_access")
    except NextcloudError:
        return OpenLinks(web_url, None, "error")
    if not token:
        return OpenLinks(web_url, None, "error")
    account.last_used_at = timezone.now()
    account.save(update_fields=["last_used_at", "updated_at"])
    host = urlparse(settings.links_base_url).netloc
    return OpenLinks(
        web_url, f"nc://open/{account.login_name}@{host}{quote(path)}?token={token}", None
    )

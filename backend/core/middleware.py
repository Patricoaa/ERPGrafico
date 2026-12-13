import logging
import threading

from django.utils.deprecation import MiddlewareMixin

from .models import ActionLog
from .services import ActionLoggingService

logger = logging.getLogger(__name__)

_current_user = threading.local()


def get_current_user_id():
    """Return the user_id of the request handling this thread, or None."""
    return getattr(_current_user, "id", None)


class CurrentUserMiddleware(MiddlewareMixin):
    """
    Stores the authenticated user id in a thread-local so model signals
    (post_save / post_delete) can read it without depending on the request.

    Reads as None for anonymous requests and for non-request contexts
    (Celery tasks, management commands) — entity-bus signals interpret
    that as "no actor" and broadcast to everyone without filtering.
    """

    def process_request(self, request):
        user = getattr(request, "user", None)
        _current_user.id = user.id if user and user.is_authenticated else None

    def process_response(self, request, response):
        _current_user.id = None
        return response

    def process_exception(self, request, exception):
        _current_user.id = None
        return None


class AuditMiddleware(MiddlewareMixin):
    """
    Middleware to automatically audit configuration changes.
    Intercepts successful state-changing requests (POST, PUT, PATCH, DELETE)
    to paths identified as 'settings' or 'configuration'.
    """

    # Paths prefixes that are considered "Configuration"
    # We can expand this list or make it dynamic
    CONFIG_PATHS = [
        "/api/company/",
        "/api/users/",
        "/api/accounting/settings/",
        "/api/core/company/",  # Just in case
    ]

    def process_response(self, request, response):
        # 1. Filter relevant methods (State changing)
        if request.method not in ["POST", "PUT", "PATCH", "DELETE"]:
            return response

        # 2. Filter success responses only (2xx)
        if not (200 <= response.status_code < 300):
            return response

        # 3. Filter authenticated users only
        if not request.user.is_authenticated:
            return response

        # 4. Check if path is relevant (Settings/Config)
        path = request.path
        is_config = any(path.startswith(prefix) for prefix in self.CONFIG_PATHS)

        # Also catch any path with 'settings' or 'config' in it
        if not is_config and ("settings" in path or "config" in path):
            is_config = True

        if not is_config:
            return response

        # 5. Log the action
        try:
            method_map = {
                "POST": "Creación",
                "PUT": "Actualización",
                "PATCH": "Actualización Parcial",
                "DELETE": "Eliminación",
            }
            action_verb = method_map.get(request.method, "Modificación")

            description = f"{action_verb} de configuración en: {path}"

            # Try to get more info from body for description if possible?
            # Safe enough just to log the endpoint access for now.

            ActionLoggingService.log_action(
                user=request.user,
                action_type=ActionLog.Type.SETTINGS_CHANGE,
                description=description,
                request=request,
                metadata={
                    "method": request.method,
                    "path": path,
                    "status_code": response.status_code,
                },
            )
        except Exception as e:
            # Never block the response due to logging failure
            print(f"Audit Middleware Error: {e}")

        return response


class SecurityAuditMiddleware(MiddlewareMixin):
    """
    Security Audit Log — registra accesos denegados (403) por usuario autenticado.

    Solo registra cuando hay usuario autenticado (anónimos → 403 genérico sin valor
    de trazabilidad). Excluye paths de health-check y assets estáticos para evitar ruido.
    No bloquea la respuesta ante cualquier fallo de escritura.
    """

    # Prefijos que nunca generan audit de 403 (ruido sin valor)
    IGNORED_PREFIXES = ["/healthz", "/static/", "/media/", "/favicon"]

    def process_response(self, request, response):
        if response.status_code != 403:
            return response

        user = getattr(request, "user", None)
        if not user or not user.is_authenticated:
            return response

        path = request.path
        if any(path.startswith(p) for p in self.IGNORED_PREFIXES):
            return response

        try:
            ActionLoggingService.log_action(
                user=user,
                action_type=ActionLog.Type.SECURITY,
                description=f"Acceso denegado (403) {request.method} {path}",
                request=request,
                metadata={
                    "method": request.method,
                    "path": path,
                    "status_code": 403,
                },
            )
        except Exception:
            # Nunca bloquear la respuesta por fallo de logging
            logger.exception("No se pudo registrar el acceso denegado")

        return response

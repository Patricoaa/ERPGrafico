import logging
from dataclasses import asdict

from django.conf import settings
from django.contrib.auth.models import Group
from django.core.cache import cache
from django.db import connection
from django.db.models import Count, Prefetch
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action, api_view, authentication_classes, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from core.api.ordering import AnnotatedOrderingFilter, person_name
from core.api.pagination import StandardResultsSetPagination
from core.api.permissions import require_perms
from core.cache import load_singleton
from core.documents.output import render_preview_pdf
from core.integrations.nextcloud_client import NextcloudClient, NextcloudError, normalize_path
from core.mixins import AuditHistoryMixin
from core.services import nextcloud_account

from .models import (
    ActionLog,
    CompanySettings,
    DocumentSettings,
    NextcloudSettings,
    User,
    UserNextcloudAccount,
)
from .serializers import (
    ActionLogSerializer,
    CompanySettingsSerializer,
    CustomTokenRefreshSerializer,
    DocumentPreviewSerializer,
    DocumentSettingsSerializer,
    GroupSerializer,
    MeSerializer,
    NextcloudSettingsSerializer,
    OpenLocalSerializer,
    PublicCompanyBrandingSerializer,
    UserSerializer,
)
from .services import (
    ActionLoggingService,
    CoreSelector,
    CoreService,
    GroupService,
    UserService,
)

logger = logging.getLogger(__name__)


class CustomTokenRefreshView(TokenRefreshView):
    serializer_class = CustomTokenRefreshSerializer

    def post(self, request, *args, **kwargs):
        response = super().post(request, *args, **kwargs)
        if response.status_code == 200:
            access_token = response.data.get("access")
            if access_token:
                response.set_cookie(
                    "access_token",
                    access_token,
                    httponly=True,
                    secure=not settings.DEBUG,
                    samesite="Strict",
                    max_age=1800,
                    path="/",
                )
        return response


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
def health(request):
    """Salud para monitores externos: sin sesión, comprueba la base de datos y la caché. No expone datos ni versiones."""
    checks = {}
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
        checks["database"] = "ok"
    except Exception:
        checks["database"] = "error"
    try:
        cache.set("health-check", "1", 10)
        checks["cache"] = "ok" if cache.get("health-check") == "1" else "error"
    except Exception:
        checks["cache"] = "error"
    healthy = all(value == "ok" for value in checks.values())
    return Response(
        {"status": "ok" if healthy else "error", **checks},
        status=status.HTTP_200_OK if healthy else status.HTTP_503_SERVICE_UNAVAILABLE,
    )


def _complete_login(request, response):
    """Sets the access cookie and logs the login. A failure here must not break the login."""
    try:
        if response.data.get("access"):
            response.set_cookie(
                "access_token",
                response.data["access"],
                httponly=True,
                secure=not settings.DEBUG,
                samesite="Strict",
                max_age=1800,
                path="/",
            )
        ActionLoggingService.log_successful_login(request.data.get("username"), request)
    except Exception:
        logger.exception("No se pudo completar el registro del inicio de sesión")


class CustomTokenObtainPairView(TokenObtainPairView):
    # Límite propio de intentos de login por IP (scope "login" en REST_FRAMEWORK.DEFAULT_THROTTLE_RATES).
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"

    def post(self, request, *args, **kwargs):
        try:
            response = super().post(request, *args, **kwargs)
        except Exception as e:
            ActionLoggingService.log_failed_login(
                request.data.get("username") or "unknown", request
            )
            raise e
        if response.status_code == 200:
            _complete_login(request, response)
        return response


class CurrentUserView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        serializer = MeSerializer(request.user)
        return Response(serializer.data)

    def patch(self, request):
        user = request.user
        serializer = MeSerializer(user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()

        # Log visual preference updates in system log
        if "theme" in request.data:
            ActionLoggingService.log_action(
                user=user,
                action_type=ActionLog.Type.SETTINGS_CHANGE,
                description=f"Usuario {user.username} cambió su preferencia de tema a '{request.data['theme']}'.",
                request=request,
            )

        return Response(serializer.data)


class MyProfileView(APIView):
    """Returns the authenticated user's full profile: user data, linked employee, payrolls, advances, and payments."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        from .user_service import UserServiceExt

        return Response(UserServiceExt.get_my_profile_data(request.user))


_PAYSLIP_PREFETCH = (
    "items",
    "items__concept",
    "allocations__movement",
    "allocations__installment",
    "payments",
)


def _posted_payroll_for_contact(payroll_id, contact_id):
    from rest_framework.exceptions import NotFound

    from hr.models import Payroll

    try:
        p = (
            Payroll.objects.select_related("employee", "employee__contact")
            .prefetch_related(*_PAYSLIP_PREFETCH)
            .get(
                id=payroll_id,
                employee__contact_id=contact_id,
                status=Payroll.Status.POSTED,
            )
        )
    except Payroll.DoesNotExist as err:
        raise NotFound("Payroll not found") from err
    return p


class MyProfilePayrollPreviewView(APIView):
    """Allows an authenticated employee to view their own payroll details (excluding employer costs)."""

    permission_classes = [IsAuthenticated]

    def get(self, request, payroll_id):
        from rest_framework.exceptions import PermissionDenied

        from hr.serializers import EmployeePayrollPreviewSerializer

        if not request.user.contact_id:
            raise PermissionDenied("User is not linked to an employee contact")
        p = _posted_payroll_for_contact(payroll_id, request.user.contact_id)
        return Response(EmployeePayrollPreviewSerializer(p).data)


class ChangePasswordView(APIView):
    """Allows the authenticated user to change their own password."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        from rest_framework.exceptions import ValidationError

        from .user_service import UserServiceExt

        try:
            return Response(UserServiceExt.change_password_from_request(request))
        except ValidationError as e:
            return Response({"detail": str(e)}, status=400)


class UserPreferenceView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(CoreService.get_user_preferences(request.user))

    def patch(self, request):
        CoreService.set_user_preferences(request.user, request.data)
        return Response(request.data)


class UserViewSet(viewsets.ModelViewSet, AuditHistoryMixin):
    filter_backends = [AnnotatedOrderingFilter]
    ordering_fields = ["id", "display_name", "is_active"]
    ordering_expressions = {"display_name": person_name()}
    pagination_class = StandardResultsSetPagination
    queryset = User.objects.all()  # Base queryset includes archived for detail/update
    serializer_class = UserSerializer

    def get_queryset(self):
        # List view filters active by default; allow ?is_active=all/false
        with_profiles = Prefetch("groups", queryset=Group.objects.select_related("profile"))
        if self.action == "retrieve":
            return super().get_queryset().prefetch_related(with_profiles)
        if self.action == "list":
            users = User.objects.prefetch_related(with_profiles).order_by("username", "id")
            is_active = self.request.query_params.get("is_active")
            if is_active == "all":
                return users
            return users.filter(is_active=is_active != "false")
        return super().get_queryset()

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        self.perform_create(serializer)
        data = dict(serializer.data)
        data["sod_warnings"] = getattr(request, "_rbac_sod_warnings", [])
        return Response(data, status=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        self.perform_update(serializer)
        data = dict(serializer.data)
        data["sod_warnings"] = getattr(request, "_rbac_sod_warnings", [])
        return Response(data)

    def perform_create(self, serializer):
        from django.db import transaction

        from core.rbac.services import RoleService

        actor = self.request.user
        new_groups = list(serializer.validated_data.get("groups") or [])
        RoleService.validate_new_user_groups(actor, new_groups)
        sod_warnings: list = []
        with transaction.atomic():
            instance = serializer.save()
            if new_groups:
                sod_warnings = RoleService.audit_new_user_groups(
                    instance, new_groups, actor, self.request
                )
        self.request._rbac_sod_warnings = [
            {"rule": w["rule"], "label": w["label"]} for w in sod_warnings
        ]

    def perform_update(self, serializer):
        from rest_framework.exceptions import PermissionDenied

        from core.rbac.services import RoleService

        actor = self.request.user
        instance = self.get_object()

        # Guard: is_superuser may only be changed by an existing superuser
        # or a user with core.security (sysadmin), and never on oneself
        # unless already a superuser.
        new_superuser = serializer.validated_data.get("is_superuser")
        if new_superuser is not None and new_superuser != instance.is_superuser:
            can_grant = actor.is_superuser or actor.has_perm("core.change_user")
            if not can_grant:
                raise PermissionDenied("No tiene permiso para modificar el flag de superusuario.")
            if not actor.is_superuser and actor == instance:
                raise PermissionDenied("No puede concederse el flag de superusuario a sí mismo.")

        is_before = instance.is_active
        is_after = serializer.validated_data.get("is_active", is_before)
        if is_before and not is_after:
            UserService.deactivate(user=instance, deactivated_by=actor, request=self.request)
            self.request._rbac_sod_warnings = []
            return

        new_groups = serializer.validated_data.get("groups")
        before_groups = (
            set(instance.groups.values_list("name", flat=True)) if new_groups is not None else None
        )
        sod_warnings: list = []
        if new_groups is not None:
            sod_warnings = RoleService.validate_role_assignment(actor, instance, list(new_groups))

        super_before = instance.is_superuser
        super().perform_update(serializer)

        if new_groups is not None:
            after_groups = set(instance.groups.values_list("name", flat=True))
            RoleService.log_user_roles_change(
                instance,
                before_groups,
                after_groups,
                actor,
                self.request,
                sod_warnings=sod_warnings,
            )

        # Log superuser flag changes
        if new_superuser is not None and new_superuser != super_before:
            from .models import ActionLog
            from .services import ActionLoggingService

            verb = "concedido" if new_superuser else "revocado"
            ActionLoggingService.log_action(
                user=actor,
                action_type=ActionLog.Type.SECURITY,
                description=f"Flag superusuario {verb} al usuario '{instance.username}' por '{actor.username}'.",
                request=self.request,
                metadata={"target_user_id": instance.pk, "granted": new_superuser},
            )

        self.request._rbac_sod_warnings = [
            {"rule": w["rule"], "label": w["label"]} for w in sod_warnings
        ]

    def destroy(self, request, *args, **kwargs):
        # Archivo pattern: hard DELETE not allowed, use PATCH is_active=false to archive
        return Response(
            {"detail": "Hard delete not allowed for Users. Use PATCH is_active=false to archive."},
            status=status.HTTP_405_METHOD_NOT_ALLOWED,
        )

    @action(detail=False, methods=["get"])
    def roles(self, request):
        from .permissions import Roles

        return Response(Roles.get_choices())


class GroupViewSet(viewsets.ModelViewSet):
    """
    Expose user groups (roles) with full CRUD.
    """

    queryset = (
        Group.objects.select_related("profile").annotate(user_count=Count("user")).order_by("name")
    )
    serializer_class = GroupSerializer
    pagination_class = None  # Master data
    action_permissions = {
        "role_composition": None,  # reviewed — GET uses view_group, PUT uses change_group
    }

    def get_queryset(self):
        qs = super().get_queryset()
        kind = self.request.query_params.get("kind")
        if kind:
            qs = qs.filter(profile__kind=kind)
        return qs

    def perform_create(self, serializer):
        instance = serializer.save()
        kind = self.request.data.get("kind", "TEAM")
        if kind == "ROLE":
            profile = instance.profile
            profile.kind = "ROLE"
            profile.save(update_fields=["kind"])

    def perform_update(self, serializer):
        GroupService.validate_mutable(serializer.instance, serializer.validated_data.get("name"))
        serializer.save()

    def perform_destroy(self, instance):
        GroupService.validate_mutable(instance)
        instance.delete()

    @action(detail=True, methods=["get", "put"], url_path="composition")
    def role_composition(self, request, pk=None):
        from rest_framework.exceptions import PermissionDenied

        from core.rbac.services import RoleService

        group = self.get_object()
        if request.method == "GET":
            if not request.user.has_perm("auth.view_group"):
                raise PermissionDenied()
            return Response(RoleService.get_composition(group))
        if not request.user.has_perm("auth.change_group"):
            raise PermissionDenied()
        sod = RoleService.apply_composition(group, request.data, request.user, request)
        return Response({"status": "ok", "sod_warnings": sod})


class CompanySettingsViewSet(viewsets.ModelViewSet, AuditHistoryMixin):
    queryset = CompanySettings.objects.all()
    serializer_class = CompanySettingsSerializer
    action_permissions = {
        # current: PUT/PATCH → change_* by method; GET is open to authenticated users
        "current": None,
    }

    @action(detail=False, methods=["get", "put", "patch"])
    def current(self, request):
        obj = CoreService.get_or_create_company_settings()

        if request.method == "GET":
            serializer = self.get_serializer(obj)
            return Response(serializer.data)

        serializer = self.get_serializer(
            obj, data=request.data, partial=(request.method == "PATCH")
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    @action(
        detail=False,
        methods=["get"],
        url_path="branding",
        permission_classes=[],  # AllowAny — explicit empty list
    )
    def branding(self, request):
        """Public endpoint: returns only name, trade_name and logo for branding (login, 404, etc.)."""
        obj = CoreService.get_or_create_company_settings()
        serializer = PublicCompanyBrandingSerializer(obj)
        return Response(serializer.data)


class DocumentSettingsViewSet(viewsets.GenericViewSet):
    """Empresa → Documentos (ADR-0169 §5): plantilla, papel y pie, con vista previa sin guardar."""

    queryset = DocumentSettings.objects.all()
    serializer_class = DocumentSettingsSerializer
    action_permissions = {
        # current: GET → view_*, PUT/PATCH → change_* (manage, ADR-0116 Clase A)
        "current": None,
        "preview": "core.change_documentsettings",
    }

    @action(detail=False, methods=["get", "patch"])
    def current(self, request):
        obj = load_singleton(DocumentSettings)
        if request.method == "GET":
            return Response(self.get_serializer(obj).data)
        serializer = self.get_serializer(obj, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    @action(detail=False, methods=["post"])
    def preview(self, request):
        """PDF de una OV de ejemplo con los valores enviados, sin guardarlos."""
        serializer = DocumentPreviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        brand_color = data.pop("brand_color", None)
        content = render_preview_pdf(
            DocumentSettings(**data), request.user, brand_color=brand_color
        )
        response = HttpResponse(content, content_type="application/pdf")
        response["Content-Disposition"] = 'inline; filename="vista-previa.pdf"'
        return response


class NextcloudSettingsViewSet(viewsets.GenericViewSet):
    """Integraciones → Nextcloud (ADR-0227): conexión, prueba y explorador."""

    queryset = NextcloudSettings.objects.all()
    serializer_class = NextcloudSettingsSerializer
    action_permissions = {
        "current": None,  # GET → view_*, PATCH → change_*
        "test": "core.change_nextcloudsettings",
        "status": None,
        "browse": None,
    }

    def get_permissions(self):
        if self.action == "current":
            verb = "view" if self.request.method in ("GET", "HEAD", "OPTIONS") else "change"
            return [require_perms(f"core.{verb}_nextcloudsettings")()]
        if self.action in ("status", "browse"):
            return [IsAuthenticated()]  # quien adjunta necesita explorar, sin ver la configuración
        return super().get_permissions()

    @action(detail=False, methods=["get", "patch"])
    def current(self, request):
        obj = load_singleton(NextcloudSettings)
        if request.method == "GET":
            return Response(self.get_serializer(obj).data)
        serializer = self.get_serializer(obj, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    @action(detail=False, methods=["get"])
    def status(self, request):
        """Si hay integración activa y a qué servidor abren los enlaces (sin credenciales)."""
        obj = NextcloudSettings.get_solo()
        active = obj.enabled and bool(obj.base_url)
        return Response({"enabled": active, "base_url": obj.links_base_url if active else ""})

    @action(detail=False, methods=["post"])
    def test(self, request):
        """Prueba la conexión guardada: lista la raíz y dice cuántos elementos ve la cuenta."""
        obj = load_singleton(NextcloudSettings)
        try:
            count = NextcloudClient(
                obj.base_url, obj.username, obj.get_app_password(), obj.root_path
            ).test_connection()
        except NextcloudError as exc:
            return Response({"ok": False, "detail": str(exc)})
        return Response({"ok": True, "entries": count})

    @action(detail=False, methods=["get"])
    def browse(self, request):
        """Contenido de una carpeta dentro de la raíz configurada. Solo lectura.

        ``scope=account`` lista desde la raíz de la cuenta de servicio, para elegir la carpeta
        raíz: solo quien puede cambiar la configuración.
        """
        from rest_framework.exceptions import PermissionDenied

        account_root = request.query_params.get("scope") == "account"
        if account_root and not request.user.has_perm("core.change_nextcloudsettings"):
            raise PermissionDenied()
        try:
            path = normalize_path(request.query_params.get("path", "/"))
            client = NextcloudClient.from_settings(
                NextcloudSettings.get_solo(), account_root=account_root
            )
            entries = client.list(path)
        except NextcloudError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response({"path": path, "entries": [asdict(e) for e in entries]})


class NextcloudAccountViewSet(viewsets.GenericViewSet):
    """Mi conexión con Nextcloud (ADR-0228): cada persona gestiona solo la suya."""

    queryset = UserNextcloudAccount.objects.none()
    permission_classes = [IsAuthenticated]
    pagination_class = None
    # Todas son de la propia persona: IsAuthenticated, sin permiso de modelo (ADR-0228).
    action_permissions = {
        "current": None,
        "connect": None,
        "poll": None,
        "disconnect": None,
        "open_local": None,
    }

    @action(detail=False, methods=["get"])
    def current(self, request):
        account = UserNextcloudAccount.objects.filter(user=request.user).first()
        return Response(
            {
                "connected": account is not None,
                "login_name": account.login_name if account else "",
                "connected_at": account.created_at if account else None,
                "last_used_at": account.last_used_at if account else None,
            }
        )

    @action(detail=False, methods=["post"])
    def connect(self, request):
        """Inicia el Login Flow v2; la persona concede el acceso en la URL devuelta."""
        return Response({"login_url": nextcloud_account.start_connect(request.user)})

    @action(detail=False, methods=["post"])
    def poll(self, request):
        return Response({"status": nextcloud_account.poll_connect(request.user)})

    @action(detail=False, methods=["post"])
    def disconnect(self, request):
        nextcloud_account.disconnect(request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=False, methods=["post"], url_path="open-local")
    def open_local(self, request):
        """Enlaces para abrir un archivo de Nextcloud: web siempre, ``nc://`` si es posible."""
        payload = OpenLocalSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        links = nextcloud_account.open_links(request.user, payload.validated_data["file_id"])
        return Response(
            {"web_url": links.web_url, "local_url": links.local_url, "reason": links.reason}
        )


class ActionLogViewSet(viewsets.ReadOnlyModelViewSet):
    pagination_class = StandardResultsSetPagination
    queryset = ActionLog.objects.select_related("user")
    serializer_class = ActionLogSerializer
    permission_classes = [require_perms("core.view_actionlog")]
    filterset_fields = ["user", "action_type"]


# Acotado: el selector consulta hasta `limit` filas por cada modelo con historial.
GLOBAL_AUDIT_LOG_MAX_LIMIT = 200


class GlobalAuditLogView(APIView):
    permission_classes = [require_perms("core.view_actionlog")]

    def get(self, request):
        try:
            limit = int(request.query_params.get("limit", 100))
        except (TypeError, ValueError):
            limit = 100
        limit = min(max(limit, 1), GLOBAL_AUDIT_LOG_MAX_LIMIT)
        category = request.query_params.get("category") or None
        VALID_CATEGORIES = {"business", "security", "technical", "config"}
        if category and category not in VALID_CATEGORIES:
            category = None
        return Response(CoreSelector.get_global_audit_log(limit, category=category))


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def logout_view(request):
    """Clear the HttpOnly access_token cookie and register the logout event."""
    if request.user and request.user.is_authenticated:
        from .models import ActionLog
        from .services import ActionLoggingService

        ActionLoggingService.log_action(
            user=request.user,
            action_type=ActionLog.Type.LOGOUT,
            description=f"Logout {request.user.username}",
            request=request,
        )
    response = Response({"detail": "Sesión cerrada."})
    response.delete_cookie("access_token", path="/")
    return response


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def server_time(request):
    """Return current server date and time"""
    from . import debug_clock

    # El instante va en UTC (G47); el día es el de Chile, porque con él se fechan los documentos.
    now = timezone.now()
    today = timezone.localdate(now)
    return Response(
        {
            "datetime": now.isoformat(),
            "date": today.isoformat(),
            "year": today.year,
            "month": today.month,
            "day": today.day,
            "timezone": str(timezone.get_current_timezone()),
            "debug_clock": debug_clock.is_enabled() and debug_clock.is_active(),
            "debug_tools": debug_clock.is_enabled(),
        }
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def system_status(request):
    """Return system information: version, git hash, and environment status"""
    from .services import CoreService

    return Response(CoreService.get_system_status())


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def entity_prefixes(request):
    """Return the canonical EntityPrefix enum as {name: prefix}."""
    from .prefix_registry import EntityPrefix

    return Response(EntityPrefix.as_dict())


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def entity_config(request):
    """Return all registered SearchableEntity configs with templates and prefixes."""
    from .registry import UniversalRegistry

    return Response(UniversalRegistry.all_entities_serializable())

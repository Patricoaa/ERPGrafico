import os
import uuid

from django.contrib.auth.models import AbstractUser
from django.contrib.contenttypes.fields import GenericForeignKey
from django.contrib.contenttypes.models import ContentType
from django.core.exceptions import ObjectDoesNotExist
from django.core.validators import RegexValidator
from django.db import models
from django.utils.translation import gettext_lazy as _
from simple_history.models import HistoricalRecords

from core.storages import PrivateMediaStorage, PublicMediaStorage
from core.validators import validate_file_extension, validate_file_size, validate_image_extension

from .abstracts import AuditedModel, DocumentNotesMixin, TimeStampedModel, TransactionalDocument
from .idempotency import IdempotencyRecord
from .period_reopen_log import PeriodReopenLog
from .rbac import GroupProfile
from .search import GlobalSearchIndex
from .sequence import DocumentSequence
from .user_preference import UserPreference

__all__ = [
    "User",
    "CompanySettings",
    "DocumentSettings",
    "NextcloudSettings",
    "UserNextcloudAccount",
    "ActionLog",
    "Attachment",
    "attachment_upload_path",
    "TimeStampedModel",
    "AuditedModel",
    "TransactionalDocument",
    "GlobalSearchIndex",
    "GroupProfile",
    "IdempotencyRecord",
    "PeriodReopenLog",
    "UserPreference",
    "DocumentSequence",
]


class User(AbstractUser):
    contact = models.OneToOneField(
        "contacts.Contact",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="system_user",
        help_text=_("Vínculo con la entidad física de Contacto"),
    )

    THEME_CHOICES = [
        ("light", "Claro"),
        ("dark", "Oscuro"),
        ("system", "Sistema"),
    ]
    theme = models.CharField(
        max_length=10,
        choices=THEME_CHOICES,
        default="system",
        help_text=_("Preferencia de tema visual para el usuario"),
    )
    history = HistoricalRecords()

    class FormMeta:
        exclude_fields = [
            "password",
            "last_login",
            "is_superuser",
            "user_permissions",
            "groups",
            "theme",
        ]


class CompanySettings(models.Model):
    name = models.CharField(_("Razón Social"), max_length=255)
    trade_name = models.CharField(_("Nombre de Fantasía"), max_length=255, blank=True)
    tax_id = models.CharField(_("RUT/Tax ID"), max_length=20)
    address = models.TextField(_("Dirección"), blank=True)
    phone = models.CharField(_("Teléfono"), max_length=20, blank=True)
    email = models.EmailField(_("Email"), blank=True)
    website = models.URLField(_("Sitio Web"), blank=True)
    logo_url = models.URLField(_("URL del Logo"), blank=True)
    logo = models.ImageField(
        _("Logo"),
        upload_to="company/logos/",
        storage=PublicMediaStorage(),
        null=True,
        blank=True,
        validators=[validate_file_size, validate_image_extension],
    )

    # Association with Contact
    contact = models.ForeignKey(
        "contacts.Contact",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="company_settings",
        help_text=_("Vínculo con el contacto que representa a esta empresa"),
    )

    # Corporate Identity
    brand_color = models.CharField(
        _("Color de marca"),
        max_length=7,
        blank=True,
        validators=[
            RegexValidator(
                r"^#[0-9A-Fa-f]{6}$", _("Use un color hexadecimal, por ejemplo #1D4ED8.")
            )
        ],
        help_text=_("Lo usa la plantilla Corporativa de los documentos impresos (ADR-0169)."),
    )
    business_activity = models.CharField(
        _("Giro / Actividad Económica"), max_length=255, blank=True
    )

    history = HistoricalRecords()

    class Meta:
        verbose_name = _("Configuración de Empresa")
        verbose_name_plural = _("Configuración de Empresa")

    class FormMeta:
        exclude_fields = []  # No sensitive fields — logo_url/logo son públicos por diseño.

    def __str__(self):
        return self.name

    def save(self, *args, **kwargs):
        # Enforce "Single Source of Truth":
        # If a contact is linked, company details MUST match that contact.
        # We pull from contact instead of pushing to it, to avoid overwriting
        # contact data with stale or empty company settings data.
        if self.contact:
            c = self.contact
            self.name = c.name
            self.tax_id = c.tax_id
            self.email = c.email
            self.phone = c.phone
            self.address = c.address

        super().save(*args, **kwargs)

        # Invalidate Redis cache
        from core.cache import CACHE_KEY_COMPANY_SETTINGS, invalidate_singleton

        invalidate_singleton(CACHE_KEY_COMPANY_SETTINGS)

    @classmethod
    def get_solo(cls):
        from core.cache import CACHE_KEY_COMPANY_SETTINGS, cached_singleton

        return cached_singleton(cls, CACHE_KEY_COMPANY_SETTINGS)


TERMS_MAX_LENGTH = 600  # que el texto fijo no empuje totales y firmas a otra hoja


class DocumentSettings(models.Model):
    """Presentación de los documentos impresos (ADR-0169 §5). Singleton de configuración (ADR-0116)."""

    class Template(models.TextChoices):
        SOBRIA = "sobria", _("Sobria")
        CORPORATIVA = "corporativa", _("Corporativa")
        CLASICA = "clasica", _("Clásica")
        TECNICA = "tecnica", _("Técnica")

    class PaperSize(models.TextChoices):
        LETTER = "letter", _("Carta")
        A4 = "a4", _("A4")
        LEGAL = "legal", _("Oficio")

    template = models.CharField(
        _("Plantilla"), max_length=20, choices=Template.choices, default=Template.SOBRIA
    )
    paper_size = models.CharField(
        _("Tamaño de papel"), max_length=10, choices=PaperSize.choices, default=PaperSize.LETTER
    )
    footer_text = models.CharField(_("Texto del pie"), max_length=300, blank=True)
    # Textos fijos por tipo (ADR-0169 §6): texto plano, sin variables. OV y OC guardan copia al confirmar.
    sale_order_terms = models.TextField(
        _("Condiciones comerciales (OV)"), max_length=TERMS_MAX_LENGTH, blank=True
    )
    purchase_order_terms = models.TextField(
        _("Condiciones de compra (OC)"), max_length=TERMS_MAX_LENGTH, blank=True
    )
    work_order_terms = models.TextField(
        _("Instrucciones de planta (OT)"), max_length=TERMS_MAX_LENGTH, blank=True
    )

    history = HistoricalRecords()

    class Meta:
        verbose_name = _("Configuración de Documentos")
        verbose_name_plural = _("Configuración de Documentos")

    def __str__(self):
        return str(_("Configuración de Documentos"))

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        from core.cache import CACHE_KEY_DOCUMENT_SETTINGS, invalidate_singleton

        invalidate_singleton(CACHE_KEY_DOCUMENT_SETTINGS)

    @classmethod
    def get_solo(cls):
        from core.cache import CACHE_KEY_DOCUMENT_SETTINGS, cached_singleton

        return cached_singleton(cls, CACHE_KEY_DOCUMENT_SETTINGS)


class NextcloudSettings(TimeStampedModel):
    """Conexión con el Nextcloud de la empresa (ADR-0227). Singleton de configuración (ADR-0116).

    La contraseña de aplicación se guarda cifrada y nunca sale por la API.
    """

    enabled = models.BooleanField(_("Activo"), default=False)
    base_url = models.URLField(_("URL de Nextcloud"), max_length=255, blank=True)
    public_url = models.URLField(
        _("Dirección para abrir enlaces"),
        max_length=255,
        blank=True,
        help_text=_(
            "La que usan las personas y su cliente de escritorio. Vacío = la URL de Nextcloud."
        ),
    )
    username = models.CharField(_("Usuario de servicio"), max_length=150, blank=True)
    app_password_encrypted = models.TextField(_("Contraseña de aplicación (cifrada)"), blank=True)
    root_path = models.CharField(
        _("Carpeta raíz"),
        max_length=500,
        blank=True,
        help_text=_("El explorador no sale de esta carpeta. Vacío = toda la cuenta de servicio."),
    )

    class Meta:
        verbose_name = _("Configuración de Nextcloud")
        verbose_name_plural = _("Configuración de Nextcloud")

    def __str__(self):
        return str(_("Configuración de Nextcloud"))

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        from core.cache import CACHE_KEY_NEXTCLOUD_SETTINGS, invalidate_singleton

        invalidate_singleton(CACHE_KEY_NEXTCLOUD_SETTINGS)

    @classmethod
    def get_solo(cls):
        from core.cache import CACHE_KEY_NEXTCLOUD_SETTINGS, cached_singleton

        return cached_singleton(cls, CACHE_KEY_NEXTCLOUD_SETTINGS)

    @property
    def links_base_url(self) -> str:
        """Servidor de los enlaces que abren las personas (el ERP habla con ``base_url``)."""
        return (self.public_url or self.base_url).rstrip("/")

    @property
    def has_app_password(self) -> bool:
        return bool(self.app_password_encrypted)

    def set_app_password(self, plain: str) -> None:
        """Cifra la contraseña. Llamar save() aparte."""
        from core.crypto import encrypt_secret

        self.app_password_encrypted = encrypt_secret(plain) if plain else ""

    def get_app_password(self) -> str:
        from core.crypto import decrypt_secret

        return decrypt_secret(self.app_password_encrypted)


class UserNextcloudAccount(TimeStampedModel):
    """Conexión de una persona con su Nextcloud (ADR-0228): usuario y contraseña de aplicación.

    Se crea una sola vez con el Login Flow v2 y no depende de la sesión del ERP. La contraseña va
    cifrada y nunca sale por la API.
    """

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="nextcloud_account")
    login_name = models.CharField(_("Usuario de Nextcloud"), max_length=150)
    app_password_encrypted = models.TextField(_("Contraseña de aplicación (cifrada)"))
    last_used_at = models.DateTimeField(_("Último uso"), null=True, blank=True)

    class Meta:
        verbose_name = _("Conexión de Nextcloud")
        verbose_name_plural = _("Conexiones de Nextcloud")

    def __str__(self):
        return f"{self.user_id} → {self.login_name}"

    def set_app_password(self, plain: str) -> None:
        """Cifra la contraseña. Llamar save() aparte."""
        from core.crypto import encrypt_secret

        self.app_password_encrypted = encrypt_secret(plain)

    def get_app_password(self) -> str:
        from core.crypto import decrypt_secret

        return decrypt_secret(self.app_password_encrypted)


class ActionLog(models.Model):
    class Type(models.TextChoices):
        # Negocio
        BUSINESS = "BUSINESS", _("Negocio")
        EXPORT = "EXPORT", _("Exportación de Datos")
        PRINT = "PRINT", _("Impresión de Documento")
        # Seguridad
        LOGIN = "LOGIN", _("Inicio de Sesión")
        LOGOUT = "LOGOUT", _("Cierre de Sesión")
        SECURITY = "SECURITY", _("Seguridad/Permisos")
        # Técnico / Sistema
        TECHNICAL = "TECHNICAL", _("Técnico/Sistema")
        SETTINGS_CHANGE = "SETTINGS_CHANGE", _("Cambio de Configuración")
        OTHER = "OTHER", _("Otro")

    # Category constants (computed, not stored)
    SECURITY_TYPES: "frozenset[str]" = frozenset({"LOGIN", "LOGOUT", "SECURITY"})
    TECHNICAL_TYPES: "frozenset[str]" = frozenset({"OTHER", "TECHNICAL"})
    BUSINESS_TYPES: "frozenset[str]" = frozenset({"EXPORT", "PRINT", "BUSINESS"})

    user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, related_name="action_logs")
    timestamp = models.DateTimeField(auto_now_add=True)
    action_type = models.CharField(max_length=30, choices=Type.choices, default=Type.OTHER)
    description = models.TextField()
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    metadata = models.JSONField(default=dict, blank=True)
    entity_type = models.CharField(max_length=100, blank=True, default="")
    entity_id = models.PositiveIntegerField(null=True, blank=True)

    class Meta:
        verbose_name = _("Log de Acción")
        verbose_name_plural = _("Logs de Acciones")
        ordering = ["-timestamp"]

    def __str__(self):
        user_str = self.user.username if self.user else "System"
        return f"{self.timestamp} - {user_str}: {self.action_type}"


def attachment_upload_path(instance, filename):
    ext = filename.split(".")[-1]
    name = f"{uuid.uuid4()}.{ext}"

    # Try to organize by model name if available
    try:
        if instance.content_type:
            model_name = instance.content_type.model
            return os.path.join("attachments", model_name, name)
    except (AttributeError, ObjectDoesNotExist):
        pass

    return os.path.join("attachments", "general", name)


class Attachment(models.Model):
    """Adjunto de una entidad: un archivo subido o una referencia viva a otra entidad (ADR-0226)."""

    class Kind(models.TextChoices):
        FILE = "FILE", _("Archivo")
        ENTITY = "ENTITY", _("Entidad del ERP")
        NEXTCLOUD = "NEXTCLOUD", _("Archivo de Nextcloud")

    kind = models.CharField(_("Tipo"), max_length=10, choices=Kind.choices, default=Kind.FILE)
    file = models.FileField(
        _("Archivo"),
        upload_to=attachment_upload_path,
        storage=PrivateMediaStorage(),
        validators=[validate_file_size, validate_file_extension],
        blank=True,
    )
    # Archivo: nombre original. Entidad: identificador al adjuntar (respaldo si desaparece).
    original_filename = models.CharField(_("Nombre Original"), max_length=255)

    # Generic Relation
    content_type = models.ForeignKey(ContentType, on_delete=models.CASCADE)
    object_id = models.PositiveIntegerField()
    content_object = GenericForeignKey("content_type", "object_id")

    # Referencia viva (kind=ENTITY): mismo par `label` + `id` que `DocumentRef` (ADR-0080).
    target_label = models.CharField(_("Etiqueta de la entidad"), max_length=100, blank=True)
    target_id = models.PositiveIntegerField(_("Id de la entidad"), null=True, blank=True)

    # Archivo de Nextcloud (kind=NEXTCLOUD): `fileid` estable y ruta al adjuntar (ADR-0227).
    remote_file_id = models.PositiveBigIntegerField(_("Id en Nextcloud"), null=True, blank=True)
    remote_path = models.CharField(_("Ruta en Nextcloud"), max_length=1000, blank=True)

    uploaded_at = models.DateTimeField(auto_now_add=True)
    user = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name="attachments"
    )

    # Metadata
    file_size = models.PositiveIntegerField(_("Tamaño (Bytes)"), null=True, blank=True)
    mime_type = models.CharField(_("Tipo MIME"), max_length=100, null=True, blank=True)

    class FormMeta:
        ui_layout = {
            "tabs": [{"id": "main", "label": "General", "fields": ["file", "original_filename"]}]
        }

    class Meta:
        verbose_name = _("Adjunto")
        verbose_name_plural = _("Adjuntos")
        ordering = ["-uploaded_at"]
        constraints = [
            models.CheckConstraint(
                condition=(
                    models.Q(
                        kind="FILE",
                        target_label="",
                        target_id__isnull=True,
                        remote_file_id__isnull=True,
                    )
                    & ~models.Q(file="")
                )
                | (
                    models.Q(
                        kind="ENTITY", file="", target_id__isnull=False, remote_file_id__isnull=True
                    )
                    & ~models.Q(target_label="")
                )
                | models.Q(
                    kind="NEXTCLOUD",
                    file="",
                    target_label="",
                    target_id__isnull=True,
                    remote_file_id__isnull=False,
                ),
                name="attachment_kind_fields_consistent",
            ),
        ]

    def __str__(self):
        return f"{self.original_filename} ({self.content_type.model} #{self.object_id})"

    def save(self, *args, **kwargs):
        if self.file and not self.file_size:
            self.file_size = self.file.size
        super().save(*args, **kwargs)

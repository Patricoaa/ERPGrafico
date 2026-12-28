from django.contrib.auth.models import Group
from django.contrib.contenttypes.fields import GenericForeignKey, GenericRelation
from django.contrib.contenttypes.models import ContentType
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils.translation import gettext_lazy as _

from core.models import TimeStampedModel, User


class Transition(models.Model):
    """
    Append-only audit log de transiciones de ciclo de vida de documentos
    (cancel / annul / purge). Nunca se actualiza ni se borra — es la pista
    de auditoría que exige deletion-policy.md.
    """

    class Type(models.TextChoices):
        CANCEL = "cancel", _("Cancelación")
        ANNUL = "annul", _("Anulación")
        PURGE = "purge", _("Purga")

    entity_type = models.CharField(_("Entidad"), max_length=100, db_index=True)  # 'sales.saleorder'
    entity_id = models.PositiveIntegerField(_("ID"), db_index=True)
    transition = models.CharField(
        _("Transición"), max_length=20, choices=Type.choices, db_index=True
    )
    reason = models.TextField(_("Motivo"), blank=True)
    user = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
        verbose_name=_("Usuario"),
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        verbose_name = _("Transición de Documento")
        verbose_name_plural = _("Transiciones de Documento")
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["entity_type", "entity_id"])]

    def __str__(self):
        return f"{self.transition} {self.entity_type}#{self.entity_id} @ {self.created_at:%Y-%m-%d %H:%M}"


class TaskAssignmentRule(models.Model):
    """
    Defines who gets assigned to specific types of tasks.
    Configurable via frontend.
    """

    task_type = models.CharField(
        _("Tipo de Tarea"),
        max_length=100,
        unique=True,
        help_text="Identificador único del tipo (ej: OT_PREPRESS_APPROVAL)",
    )
    description = models.CharField(_("Descripción"), max_length=255, blank=True)

    assigned_user = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assignment_rules",
        verbose_name=_("Usuario Asignado por Defecto"),
    )

    assigned_group = models.ForeignKey(
        Group,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assignment_rules",
        verbose_name=_("Grupo Asignado"),
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = _("Regla de Asignación")
        verbose_name_plural = _("Reglas de Asignación")

    def __str__(self):
        return f"{self.task_type} -> {self.assigned_user or self.assigned_group}"


class Task(models.Model):
    class Status(models.TextChoices):
        PENDING = "PENDING", _("Pendiente")
        IN_PROGRESS = "IN_PROGRESS", _("En Proceso")
        COMPLETED = "COMPLETED", _("Completada")
        REJECTED = "REJECTED", _("Rechazada")
        CANCELLED = "CANCELLED", _("Cancelada")

    class Priority(models.TextChoices):
        LOW = "LOW", _("Baja")
        MEDIUM = "MEDIUM", _("Media")
        HIGH = "HIGH", _("Alta")
        CRITICAL = "CRITICAL", _("Crítica")

    class Category(models.TextChoices):
        APPROVAL = "APPROVAL", _("Aprobación de Flujo")
        TASK = "TASK", _("Tarea Operativa")

    title = models.CharField(_("Título"), max_length=255)
    description = models.TextField(_("Descripción"), blank=True)

    task_type = models.CharField(_("Tipo"), max_length=100, db_index=True)
    status = models.CharField(
        _("Estado"), max_length=20, choices=Status.choices, default=Status.PENDING, db_index=True
    )
    priority = models.CharField(
        _("Prioridad"), max_length=20, choices=Priority.choices, default=Priority.MEDIUM
    )

    # Assignment
    assigned_to = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name="assigned_tasks"
    )
    assigned_group = models.ForeignKey(
        Group,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assigned_tasks",
        verbose_name=_("Grupo Asignado"),
    )
    created_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name="created_tasks"
    )
    completed_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="completed_tasks",
        verbose_name=_("Completada por"),
        help_text="Usuario que completó/aprobó esta tarea",
    )

    # Category
    category = models.CharField(
        _("Categoría"),
        max_length=20,
        choices=Category.choices,
        default=Category.APPROVAL,
        db_index=True,
        help_text="APPROVAL: Aprobación de flujo | TASK: Tarea operativa",
    )

    required_permission = models.CharField(
        _("Permiso Requerido"),
        max_length=100,
        blank=True,
        default="",
        help_text="codename app_label.action_model — si se especifica, solo usuarios con este permiso pueden completar la tarea.",
    )

    # Generic Link to any object (OT, OC, Invoice, etc)
    content_type = models.ForeignKey(ContentType, on_delete=models.CASCADE, null=True, blank=True)
    object_id = models.PositiveIntegerField(null=True, blank=True)
    content_object = GenericForeignKey("content_type", "object_id")

    # Extra data (JSON)
    data = models.JSONField(default=dict, blank=True)

    notes = models.TextField(_("Notas"), blank=True)
    attachments = GenericRelation("core.Attachment")

    due_date = models.DateTimeField(_("Fecha Vencimiento"), null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = _("Tarea")
        verbose_name_plural = _("Tareas")
        ordering = ["-created_at"]

    def __str__(self):
        return f"[{self.status}] {self.title}"

    def comment_permission_source(self):
        """Los comentarios de una tarea heredan el permiso de la entidad a la que pertenece:
        la conversación de una aprobación de OT se ve con `production.view_workorder` (ADR-0111).
        """
        return self.content_object

    def target_ref(self) -> dict | None:
        """Registro de la tarea: `{label, id}` (ADR-0262), o None. Sin consultas.

        La solicitud de crédito del POS no tiene documento todavía: su registro es el cliente.
        """
        if self.content_type_id and self.object_id:
            from core.documents.types import DocumentTypeRegistry

            model = ContentType.objects.get_for_id(self.content_type_id).model_class()
            if model is not None:
                return {"label": DocumentTypeRegistry.label_for(model), "id": self.object_id}
        customer_id = (self.data or {}).get("customer_id")
        return {"label": "contacts.contact", "id": customer_id} if customer_id else None


class TaskEvent(models.Model):
    """Append-only log of task decisions and lifecycle changes (approved, rejected, reopened…).

    ``Task`` keeps only its latest state — reopening a stage clears who approved it and the
    next approval overwrites the notes — so the step's approval history is read from here.
    """

    class Action(models.TextChoices):
        COMPLETED = "COMPLETED", _("Aprobada")
        REJECTED = "REJECTED", _("Rechazada")
        REOPENED = "REOPENED", _("Reabierta")

    task = models.ForeignKey(Task, on_delete=models.CASCADE, related_name="events")
    action = models.CharField(_("Acción"), max_length=20, choices=Action.choices)
    user = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name="task_events"
    )
    notes = models.TextField(_("Notas"), blank=True)
    # Ids of the task attachments added with this action (they live on the task).
    attachment_ids = models.JSONField(default=list, blank=True)
    # Confirmations ticked with this action (e.g. {"design_approved": true}).
    confirmations = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = _("Evento de tarea")
        verbose_name_plural = _("Eventos de tarea")
        ordering = ["created_at"]

    def __str__(self):
        return f"{self.task_id} {self.action} @ {self.created_at:%Y-%m-%d %H:%M}"


class Notification(models.Model):
    class Type(models.TextChoices):
        INFO = "INFO", _("Información")
        SUCCESS = "SUCCESS", _("Éxito")
        WARNING = "WARNING", _("Advertencia")
        ERROR = "ERROR", _("Error")

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="notifications")
    title = models.CharField(_("Título"), max_length=255)
    message = models.TextField(_("Mensaje"))

    type = models.CharField(max_length=20, choices=Type.choices, default=Type.INFO)
    read = models.BooleanField(_("Leída"), default=False)

    # Solo destinos que no son documentos (p. ej. `/sales/pos?draftId=`). Un documento se abre por
    # `data["target"] = {label, id}` (ADR-0168): el frontend arma el enlace.
    link = models.CharField(
        _("Enlace"), max_length=500, blank=True, help_text="URL relativa para redirigir al usuario"
    )
    data = models.JSONField(default=dict, blank=True)
    notification_type = models.CharField(
        _("Tipo de Evento"), max_length=100, blank=True, db_index=True
    )

    # Construct link context
    content_type = models.ForeignKey(ContentType, on_delete=models.CASCADE, null=True, blank=True)
    object_id = models.PositiveIntegerField(null=True, blank=True)
    content_object = GenericForeignKey("content_type", "object_id")

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = _("Notificación")
        verbose_name_plural = _("Notificaciones")
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.user}: {self.title}"

    @property
    def target(self) -> dict | None:
        """Registro que abre la notificación: `{label, id}` (ADR-0168), o None."""
        target = (self.data or {}).get("target")
        return target if isinstance(target, dict) else None

    def target_ref(self) -> dict | None:
        """`target` bien formado, para resolver su código visible (ADR-0262)."""
        target = self.target
        return target if target and target.get("label") and target.get("id") else None


class WorkflowSettings(TimeStampedModel):
    """
    Singleton model for global workflow configurations.
    NOTE: created_at / updated_at heredados de TimeStampedModel (T-14).
    WorkflowSettings tenía updated_at manual; ahora heredado. Se añade created_at.
    """

    # F29 Recurring Task Days
    f29_creation_day = models.PositiveIntegerField(
        _("Día Creación F29"),
        default=12,
        validators=[MinValueValidator(1), MaxValueValidator(28)],
        help_text=_("Día del mes para generar la tarea de creación del F29"),
    )
    f29_payment_day = models.PositiveIntegerField(
        _("Día Pago F29"),
        default=20,
        validators=[MinValueValidator(1), MaxValueValidator(28)],
        help_text=_("Día del mes para generar la tarea de pago del F29"),
    )
    period_close_day = models.PositiveIntegerField(
        _("Día Cierre Periodo"),
        default=5,
        validators=[MinValueValidator(1), MaxValueValidator(28)],
        help_text=_("Día del mes para generar la tarea de cierre de periodo contable"),
    )

    # Notification Settings
    low_margin_threshold_percent = models.DecimalField(
        _("Umbral de Margen Bajo (%)"),
        max_digits=5,
        decimal_places=2,
        default=10.00,
        validators=[MinValueValidator(0)],
        help_text=_(
            "Si el margen de un producto baja de este porcentaje, se envía una notificación (0 para desactivar)."
        ),
    )

    # updated_at heredado de TimeStampedModel; campo manual eliminado (T-14).

    class Meta:
        verbose_name = _("Configuración de Flujo")
        verbose_name_plural = _("Configuración de Flujos")

    class FormMeta:
        exclude_fields = []  # Sin campos sensibles — días de ciclo y umbrales numéricos.

    def __str__(self):
        return "Configuración de Flujo Global"

    def save(self, *args, **kwargs):
        self.pk = 1  # Force singleton
        super().save(*args, **kwargs)
        # Invalidate Redis cache
        from core.cache import CACHE_KEY_WORKFLOW_SETTINGS, invalidate_singleton

        invalidate_singleton(CACHE_KEY_WORKFLOW_SETTINGS)

    @classmethod
    def get_settings(cls):
        from core.cache import CACHE_KEY_WORKFLOW_SETTINGS, cached_singleton

        return cached_singleton(cls, CACHE_KEY_WORKFLOW_SETTINGS)


class ApprovalPolicy(TimeStampedModel):
    """
    Regla de aprobación por tipo de documento y monto mínimo.
    forbid_self_approval bloquea (PermissionDenied) cuando está activo;
    el warn-only de Fase 3 (task._sod_warnings) opera de forma independiente.
    """

    document_type = models.CharField(
        _("Tipo de Documento"),
        max_length=100,
        unique=True,
        help_text="Etiqueta Django canónica, app_label.model (ej: production.workorder).",
    )
    min_amount = models.DecimalField(
        _("Monto Mínimo"),
        max_digits=12,
        decimal_places=2,
        null=True,
        blank=True,
        help_text="Si se especifica, la política aplica solo cuando el documento supera este monto.",
    )
    required_permission = models.CharField(
        _("Permiso Requerido"),
        max_length=100,
        blank=True,
        help_text="codename app_label.action_model para aprobar este tipo de documento.",
    )
    forbid_self_approval = models.BooleanField(
        _("Prohibir Auto-aprobación"),
        default=False,
        help_text="Si está activado, bloquea (PermissionDenied) cuando el aprobador es el mismo que el creador del documento.",
    )
    approvals_required = models.PositiveIntegerField(
        _("Aprobaciones Requeridas"),
        default=1,
    )

    class Meta:
        verbose_name = _("Política de Aprobación")
        verbose_name_plural = _("Políticas de Aprobación")
        ordering = ["document_type"]

    def __str__(self):
        return f"ApprovalPolicy({self.document_type})"


class NotificationRule(models.Model):
    """
    Defines who gets notified for specific system events.
    """

    notification_type = models.CharField(
        _("Tipo de Notificación"),
        max_length=100,
        unique=True,
        help_text="Identificador único (ej: POS_CREDIT_APPROVAL, SUBSCRIPTION_OC_CREATED)",
    )
    description = models.CharField(_("Descripción"), max_length=255, blank=True)

    notify_creator = models.BooleanField(
        _("Notificar al Creador"),
        default=True,
        help_text="Si está marcado, se notificará al usuario que inició la acción (ej: quien pidió el crédito).",
    )

    assigned_user = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="notification_rules",
        verbose_name=_("Usuario Extra a Notificar"),
    )

    assigned_group = models.ForeignKey(
        Group,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="notification_rules",
        verbose_name=_("Grupo Extra a Notificar"),
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = _("Regla de Notificación")
        verbose_name_plural = _("Reglas de Notificación")

    def __str__(self):
        destinatarios = []
        if self.notify_creator:
            destinatarios.append("Creador")
        if self.assigned_user:
            destinatarios.append(str(self.assigned_user))
        if self.assigned_group:
            destinatarios.append(f"Grupo:{self.assigned_group.name}")
        return f"{self.notification_type} -> {', '.join(destinatarios)}"


class Comment(models.Model):
    """
    Polymorphic comment attached to any model (WorkOrder, SaleOrder, etc.).
    Comments on linked objects (e.g. OT ↔ OV) are surfaced together at query time.
    """

    content_type = models.ForeignKey(ContentType, on_delete=models.CASCADE)
    object_id = models.PositiveIntegerField()
    content_object = GenericForeignKey("content_type", "object_id")

    user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, related_name="comments")
    text = models.TextField()
    # Hilo de un nivel (ADR-0111): las respuestas cuelgan siempre del comentario raíz.
    parent = models.ForeignKey(
        "self", on_delete=models.PROTECT, null=True, blank=True, related_name="replies"
    )
    edited_at = models.DateTimeField(null=True, blank=True)
    # Soft delete: el comentario se conserva para no romper el hilo (deletion-policy.md).
    deleted_at = models.DateTimeField(null=True, blank=True)
    deleted_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    attachments = GenericRelation("core.Attachment")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["created_at"]
        verbose_name = _("Comentario")
        verbose_name_plural = _("Comentarios")
        indexes = [
            models.Index(fields=["content_type", "object_id"]),
            models.Index(fields=["content_type", "object_id", "parent"]),
        ]

    def __str__(self):
        return f"{self.user} @ {self.created_at:%Y-%m-%d}: {self.text[:50]}"

    @property
    def is_deleted(self) -> bool:
        return self.deleted_at is not None


class CommentMention(models.Model):
    """Mención @usuario o @equipo dentro de un Comment (ADR-0111)."""

    comment = models.ForeignKey(Comment, on_delete=models.CASCADE, related_name="mentions")
    user = models.ForeignKey(
        User, on_delete=models.CASCADE, null=True, blank=True, related_name="comment_mentions"
    )
    group = models.ForeignKey(
        Group, on_delete=models.CASCADE, null=True, blank=True, related_name="comment_mentions"
    )

    class Meta:
        verbose_name = _("Mención")
        verbose_name_plural = _("Menciones")
        constraints = [
            models.CheckConstraint(
                condition=(
                    models.Q(user__isnull=False, group__isnull=True)
                    | models.Q(user__isnull=True, group__isnull=False)
                ),
                name="commentmention_user_xor_group",
            ),
            models.UniqueConstraint(
                fields=["comment", "user"],
                condition=models.Q(user__isnull=False),
                name="commentmention_unique_user",
            ),
            models.UniqueConstraint(
                fields=["comment", "group"],
                condition=models.Q(group__isnull=False),
                name="commentmention_unique_group",
            ),
        ]

    def __str__(self):
        return f"@{self.user or self.group} in comment {self.comment_id}"

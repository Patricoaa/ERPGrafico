from django.contrib.auth import get_user_model
from rest_framework import serializers

from core.serializers import AttachmentSerializer

from .models import (
    ApprovalPolicy,
    Comment,
    Notification,
    NotificationRule,
    Task,
    TaskAssignmentRule,
    TaskEvent,
    WorkflowSettings,
)


class TaskUserSerializer(serializers.ModelSerializer):
    """Minimal user embedded in task responses (`TaskUserData` in the frontend): no per-user queries."""

    class Meta:
        model = get_user_model()
        fields = ["id", "username", "first_name", "last_name"]


class TaskEventSerializer(serializers.ModelSerializer):
    """One entry of a task's history. Attachments are resolved from the task's own (prefetched) list."""

    user_name = serializers.SerializerMethodField()
    attachments_data = serializers.SerializerMethodField()

    class Meta:
        model = TaskEvent
        fields = [
            "id",
            "action",
            "user",
            "user_name",
            "notes",
            "confirmations",
            "attachments_data",
            "created_at",
        ]

    def get_user_name(self, obj):
        if not obj.user:
            return None
        return obj.user.get_full_name() or obj.user.username

    def get_attachments_data(self, obj):
        if not obj.attachment_ids:
            return []
        wanted = set(obj.attachment_ids)
        return [
            {
                "id": a.id,
                "file": a.file.url if a.file else None,
                "original_filename": a.original_filename,
            }
            for a in obj.task.attachments.all()
            if a.id in wanted
        ]


class TaskSerializer(serializers.ModelSerializer):
    assigned_to_data = TaskUserSerializer(source="assigned_to", read_only=True)
    created_by_data = TaskUserSerializer(source="created_by", read_only=True)
    completed_by_data = TaskUserSerializer(source="completed_by", read_only=True)
    attachments_data = AttachmentSerializer(source="attachments", many=True, read_only=True)
    events_data = TaskEventSerializer(source="events", many=True, read_only=True)

    # We might want group data too
    assigned_group_name = serializers.ReadOnlyField(source="assigned_group.name")

    # Registro de la tarea con su código visible (ADR-0262). Lo resuelve `attach_targets` en la
    # lista de la bandeja; en las tareas anidadas de una OT queda en null: la OT ya es el registro.
    target = serializers.SerializerMethodField()

    def get_target(self, obj):
        return getattr(obj, "resolved_target", None)

    class Meta:
        model = Task
        fields = "__all__"
        read_only_fields = [
            "task_type",
            "assigned_to",
            "assigned_group",
            "category",
            "required_permission",
            "content_type",
            "object_id",
            "data",
            "created_by",
            "created_at",
            "updated_at",
            "status",
            "completed_at",
            "completed_by",
        ]

    def validate(self, attrs):
        protected_fields = {
            "task_type",
            "status",
            "assigned_to",
            "assigned_group",
            "category",
            "required_permission",
            "content_type",
            "object_id",
            "data",
        }
        attempted = protected_fields.intersection(self.initial_data)
        if attempted:
            raise serializers.ValidationError(
                {
                    field: "Este campo se administra mediante las reglas y acciones de workflow."
                    for field in attempted
                }
            )
        assigned_to = attrs.get("assigned_to", getattr(self.instance, "assigned_to", None))
        assigned_group = attrs.get("assigned_group", getattr(self.instance, "assigned_group", None))
        if assigned_to and assigned_group:
            raise serializers.ValidationError(
                "Una tarea no puede asignarse simultáneamente a una persona y a un grupo."
            )
        return attrs

    def create(self, validated_data):
        # Auto-set created_by
        request = self.context.get("request")
        if request and hasattr(request, "user"):
            validated_data["created_by"] = request.user
        return super().create(validated_data)


class NotificationSerializer(serializers.ModelSerializer):
    # Registro a abrir (ADR-0168) con su código visible, que resuelve `attach_targets` (ADR-0262).
    target = serializers.SerializerMethodField()

    def get_target(self, obj):
        return getattr(obj, "resolved_target", None) or obj.target

    class Meta:
        model = Notification
        fields = "__all__"
        read_only_fields = ["user", "created_at"]


class _GroupMinSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()


class TaskAssignmentRuleSerializer(serializers.ModelSerializer):
    assigned_user_data = TaskUserSerializer(source="assigned_user", read_only=True)
    assigned_group_data = _GroupMinSerializer(source="assigned_group", read_only=True)

    class Meta:
        model = TaskAssignmentRule
        fields = "__all__"

    def validate(self, attrs):
        assigned_user = attrs.get("assigned_user", getattr(self.instance, "assigned_user", None))
        assigned_group = attrs.get("assigned_group", getattr(self.instance, "assigned_group", None))
        if assigned_user and assigned_group:
            raise serializers.ValidationError(
                "Una regla no puede asignar simultáneamente a una persona y a un grupo."
            )
        return attrs


class WorkflowSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = WorkflowSettings
        fields = [
            "f29_creation_day",
            "f29_payment_day",
            "period_close_day",
            "low_margin_threshold_percent",
            "updated_at",
        ]
        read_only_fields = ["updated_at"]


class NotificationRuleSerializer(serializers.ModelSerializer):
    assigned_user_data = TaskUserSerializer(source="assigned_user", read_only=True)
    assigned_group_name = serializers.ReadOnlyField(source="assigned_group.name")

    class Meta:
        model = NotificationRule
        fields = "__all__"

    def validate(self, attrs):
        assigned_user = attrs.get("assigned_user", getattr(self.instance, "assigned_user", None))
        assigned_group = attrs.get("assigned_group", getattr(self.instance, "assigned_group", None))
        if assigned_user and assigned_group:
            raise serializers.ValidationError(
                "Una regla no puede notificar simultáneamente a una persona y a un grupo."
            )
        return attrs


class ApprovalPolicySerializer(serializers.ModelSerializer):
    def validate_document_type(self, value):
        from .approval_policies import CANONICAL_DOCUMENT_TYPES, canonicalize_document_type

        canonical = canonicalize_document_type(value)
        if canonical not in CANONICAL_DOCUMENT_TYPES:
            raise serializers.ValidationError(
                "Tipo de documento no soportado por el flujo de aprobaciones."
            )
        return canonical

    def validate_approvals_required(self, value):
        if value < 1:
            raise serializers.ValidationError("Se requiere al menos una aprobación.")
        return value

    class Meta:
        model = ApprovalPolicy
        fields = "__all__"
        read_only_fields = ["created_at", "updated_at"]


class CommentSerializer(serializers.ModelSerializer):
    user_name = serializers.SerializerMethodField()
    source_label = serializers.SerializerMethodField()

    class Meta:
        model = Comment
        fields = ["id", "user", "user_name", "text", "created_at", "source_label"]
        read_only_fields = ["id", "user", "user_name", "created_at", "source_label"]

    def get_user_name(self, obj):
        if obj.user:
            return obj.user.get_full_name() or obj.user.username
        return "Sistema"

    def get_source_label(self, obj):
        from core.prefix_registry import EntityPrefix

        model_name = obj.content_type.model if obj.content_type else ""
        if model_name == "workorder":
            return EntityPrefix.WORK_ORDER
        if model_name in ("saleorder", "invoice"):
            return EntityPrefix.SALE_ORDER
        return model_name.upper()

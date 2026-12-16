from django.contrib.auth.models import Group
from rest_framework import serializers
from rest_framework_simplejwt.exceptions import InvalidToken
from rest_framework_simplejwt.serializers import TokenRefreshSerializer

from core.models import (
    ActionLog,
    Attachment,
    CompanySettings,
    DocumentSettings,
    NextcloudSettings,
    User,
    UserPreference,
)
from core.serializers.mixins import EditLockDetailMixin


class CustomTokenRefreshSerializer(TokenRefreshSerializer):
    def validate(self, attrs):
        try:
            return super().validate(attrs)
        except User.DoesNotExist as err:
            raise InvalidToken("User does not exist") from err


class UserSerializer(EditLockDetailMixin, serializers.ModelSerializer):
    permissions = serializers.SerializerMethodField()
    groups = serializers.SlugRelatedField(
        many=True, slug_field="name", queryset=Group.objects.all(), required=False
    )
    email = serializers.EmailField(required=False, allow_blank=True)
    first_name = serializers.CharField(required=False, allow_blank=True)
    last_name = serializers.CharField(required=False, allow_blank=True)
    contact = serializers.PrimaryKeyRelatedField(
        queryset=Group.objects.none(),  # Set in __init__
        required=True,
        allow_null=False,
    )
    password = serializers.CharField(write_only=True, required=False)

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "is_active",
            "is_superuser",
            "permissions",
            "groups",
            "password",
            "contact",
            "theme",
        ]
        read_only_fields = ["id"]

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        from contacts.models import Contact

        self.fields["contact"].queryset = Contact.objects.all()

        # Prevent N+1 on list view by removing permissions field
        view = self.context.get("view")
        if view and getattr(view, "action", None) == "list":
            self.fields.pop("permissions", None)

    def get_permissions(self, obj):
        return list(obj.get_all_permissions())

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["groups"] = [
            {
                "id": g.id,
                "name": g.name,
                "kind": g.profile.kind if hasattr(g, "profile") else None,
            }
            for g in instance.groups.all()
        ]
        return data

    def _sync_contact_data(self, validated_data):
        contact = validated_data.get("contact")
        if contact:
            # Sync personal info from contact
            validated_data["email"] = contact.email
            # Split contact_name or name if needed, or just use as is
            # Contact model has 'name' (Razon Social) and 'contact_name' (Persona)
            # We'll use contact_name for first_name if available, otherwise name
            full_name = contact.contact_name or contact.name
            parts = full_name.split(" ", 1)
            validated_data["first_name"] = parts[0]
            validated_data["last_name"] = parts[1] if len(parts) > 1 else ""
        return validated_data

    def create(self, validated_data):
        groups_data = validated_data.pop("groups", [])
        password = validated_data.pop("password", None)
        validated_data = self._sync_contact_data(validated_data)

        user = User.objects.create(**validated_data)
        if password:
            user.set_password(password)
            user.save()
        user.groups.set(groups_data)
        return user

    def update(self, instance, validated_data):
        groups_data = validated_data.pop("groups", None)
        password = validated_data.pop("password", None)
        validated_data = self._sync_contact_data(validated_data)

        for attr, value in validated_data.items():
            setattr(instance, attr, value)

        if password:
            instance.set_password(password)

        instance.save()

        if groups_data is not None:
            instance.groups.set(groups_data)

        return instance


class MeSerializer(UserSerializer):
    """Self-service serializer for /me: same shape as UserSerializer, but only
    `theme` is writable (prevents self role/status escalation)."""

    class Meta(UserSerializer.Meta):
        read_only_fields = [f for f in UserSerializer.Meta.fields if f != "theme"]

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        # DRF ignores Meta.read_only_fields for explicitly declared fields
        # (groups, email, contact, ...), so force it here.
        for name, field in self.fields.items():
            if name != "theme" and name != "password":
                field.read_only = True
                field.required = False
        self.fields.pop("password", None)


class GroupSerializer(EditLockDetailMixin, serializers.ModelSerializer):
    user_count = serializers.IntegerField(read_only=True)
    kind = serializers.SerializerMethodField()
    is_system = serializers.SerializerMethodField()
    description = serializers.SerializerMethodField()
    bundles = serializers.SerializerMethodField()

    class Meta:
        model = Group
        fields = ["id", "name", "user_count", "kind", "is_system", "description", "bundles"]

    def get_kind(self, obj):
        try:
            return obj.profile.kind
        except AttributeError:
            return None

    def get_is_system(self, obj):
        try:
            return obj.profile.is_system
        except AttributeError:
            return False

    def get_description(self, obj):
        try:
            return obj.profile.description
        except AttributeError:
            return ""

    def get_bundles(self, obj):
        try:
            return obj.profile.bundles or []
        except AttributeError:
            return []


class AttachmentSerializer(serializers.ModelSerializer):
    uploaded_at = serializers.DateTimeField(read_only=True)
    file_size_formatted = serializers.SerializerMethodField()
    user_name = serializers.ReadOnlyField(source="user.username")
    target = serializers.SerializerMethodField()

    class Meta:
        model = Attachment
        fields = [
            "id",
            "kind",
            "target",
            "file",
            "original_filename",
            "content_type",
            "object_id",
            "uploaded_at",
            "user",
            "user_name",
            "file_size",
            "file_size_formatted",
            "mime_type",
        ]
        read_only_fields = ["id", "kind", "uploaded_at", "file_size", "mime_type"]

    def get_target(self, obj):
        """Referencia viva `{label, id}` de un adjunto de entidad; sin consultas (ADR-0226)."""
        if obj.kind == Attachment.Kind.ENTITY:
            return {"label": obj.target_label, "id": obj.target_id}
        if obj.kind == Attachment.Kind.NEXTCLOUD:
            return {"file_id": obj.remote_file_id, "path": obj.remote_path}
        return None

    def get_file_size_formatted(self, obj):
        if not obj.file_size:
            return "0 B"
        size = float(obj.file_size)
        for unit in ["B", "KB", "MB", "GB"]:
            if size < 1024.0:
                return f"{size:.1f} {unit}"
            size /= 1024.0
        return f"{size:.1f} TB"


class OpenLocalSerializer(serializers.Serializer):
    """Archivo de Nextcloud que la persona quiere abrir; lo decide su propio acceso en Nextcloud."""

    file_id = serializers.IntegerField(min_value=1)


class AttachmentReferencesSerializer(serializers.Serializer):
    """Referencias a adjuntar sin subir archivos: entidades y archivos de Nextcloud (ADR-0227)."""

    entity_refs = serializers.ListField(child=serializers.CharField(), required=False, default=list)
    nextcloud_refs = serializers.ListField(
        child=serializers.CharField(), required=False, default=list
    )

    def validate_entity_refs(self, value: list[str]):
        from core.services.attachments import parse_entity_ref

        return [parse_entity_ref(raw) for raw in value]

    def validate_nextcloud_refs(self, value: list[str]):
        from core.services.attachments import parse_nextcloud_ref

        return [parse_nextcloud_ref(raw) for raw in value]

    def validate(self, attrs):
        if not (attrs["entity_refs"] or attrs["nextcloud_refs"]):
            raise serializers.ValidationError("Indica al menos una referencia.")
        return attrs


class PublicCompanyBrandingSerializer(serializers.ModelSerializer):
    """Minimal read-only serializer for unauthenticated branding (login, 404, etc.)."""

    class Meta:
        model = CompanySettings
        fields = ["name", "trade_name", "logo", "logo_url"]
        read_only_fields = fields


class CompanySettingsSerializer(serializers.ModelSerializer):
    name = serializers.CharField(required=False, allow_blank=True)
    tax_id = serializers.CharField(required=False, allow_blank=True)

    class Meta:
        model = CompanySettings
        fields = "__all__"

    def validate(self, attrs):
        # If a contact is provided but basic fields are missing, we could auto-populate them
        # However, it's better to let the frontend handle the 'sync' button or logic
        # But we can at least ensure RUT/Tax ID is consistent if contact is present
        contact = attrs.get("contact")
        if contact:
            if not attrs.get("name"):
                attrs["name"] = contact.name
            if not attrs.get("tax_id"):
                attrs["tax_id"] = contact.tax_id
            if not attrs.get("email") and contact.email:
                attrs["email"] = contact.email
            if not attrs.get("phone") and contact.phone:
                attrs["phone"] = contact.phone
            if not attrs.get("address") and contact.address:
                attrs["address"] = contact.address
        return attrs


class DocumentSettingsSerializer(serializers.ModelSerializer):
    """Presentación de los documentos impresos (ADR-0169 §5)."""

    class Meta:
        model = DocumentSettings
        fields = [
            "template",
            "paper_size",
            "footer_text",
            "sale_order_terms",
            "purchase_order_terms",
            "work_order_terms",
        ]


class NextcloudSettingsSerializer(serializers.ModelSerializer):
    """La contraseña es de solo escritura: nunca se devuelve, solo ``has_app_password``."""

    app_password = serializers.CharField(
        write_only=True, required=False, allow_blank=True, trim_whitespace=True
    )
    has_app_password = serializers.BooleanField(read_only=True)

    class Meta:
        model = NextcloudSettings
        fields = [
            "enabled",
            "base_url",
            "public_url",
            "username",
            "app_password",
            "has_app_password",
            "root_path",
        ]

    def validate_root_path(self, value: str) -> str:
        from core.integrations.nextcloud_client import NextcloudError, normalize_path

        try:
            path = normalize_path(value)
        except NextcloudError as exc:
            raise serializers.ValidationError(str(exc)) from exc
        return "" if path == "/" else path

    def validate(self, attrs):
        merged = {
            "enabled": self.instance.enabled,
            "base_url": self.instance.base_url,
            "username": self.instance.username,
            **attrs,
        }
        has_password = bool(attrs.get("app_password")) or self.instance.has_app_password
        if merged["enabled"] and not (merged["base_url"] and merged["username"] and has_password):
            raise serializers.ValidationError(
                "Para activar indica la URL, el usuario y la contraseña de aplicación."
            )
        return attrs

    def update(self, instance, validated_data):
        password = validated_data.pop("app_password", None)
        for field, value in validated_data.items():
            setattr(instance, field, value)
        if password:
            instance.set_app_password(password)
        instance.save()
        return instance


class DocumentPreviewSerializer(DocumentSettingsSerializer):
    """Valores sin guardar para la vista previa; `brand_color` vacío usa el color por defecto."""

    brand_color = serializers.RegexField(r"^#[0-9A-Fa-f]{6}$", required=False, allow_blank=True)

    class Meta(DocumentSettingsSerializer.Meta):
        fields = [*DocumentSettingsSerializer.Meta.fields, "brand_color"]


class ActionLogSerializer(serializers.ModelSerializer):
    user_name = serializers.ReadOnlyField(source="user.username")
    action_type_display = serializers.CharField(source="get_action_type_display", read_only=True)

    class Meta:
        model = ActionLog
        fields = [
            "id",
            "user",
            "user_name",
            "timestamp",
            "action_type",
            "action_type_display",
            "description",
            "ip_address",
            "metadata",
            "entity_type",
            "entity_id",
        ]


class HistoricalRecordSerializer(serializers.Serializer):
    history_id = serializers.IntegerField()
    history_date = serializers.DateTimeField()
    history_change_reason = serializers.CharField()
    history_type = serializers.CharField()
    history_user_id = serializers.IntegerField()
    history_user_username = serializers.SerializerMethodField()

    # We'll use a dynamic field for the model data
    def to_representation(self, instance):
        ret = super().to_representation(instance)
        # Add the fields from the model
        for field in instance._meta.fields:
            name = field.name
            if name.startswith("history_"):
                continue

            # Use attname for relations to avoid DB lookup and DoesNotExist errors
            # This is critical for historical records where the related object might have been deleted
            if field.is_relation and field.attname:
                try:
                    value = getattr(instance, field.attname)
                except Exception:
                    value = None
            else:
                value = getattr(instance, name)

            # If it's a model instance (Foreign Key) that somehow got resolved, get its primary key
            if hasattr(value, "pk") and hasattr(value, "_meta"):
                ret[name] = value.pk
            else:
                ret[name] = value
        return ret

    def get_history_user_username(self, obj):
        return obj.history_user.username if obj.history_user else "System"


class UserPreferenceSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserPreference
        fields = ["id", "key", "value", "updated_at"]
        read_only_fields = ["id", "updated_at"]

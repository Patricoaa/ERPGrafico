
from rest_framework import serializers

from core.edit_policy import edit_lock, frozen_fields, is_editable


class CreatedByMixin:
    """
    Mixin for DRF serializers to automatically populate the 'created_by' field
    with the current authenticated user on creation.
    """
    def create(self, validated_data):
        request = self.context.get("request")
        if request and hasattr(request, "user") and request.user.is_authenticated:
            validated_data["created_by"] = request.user
        return super().create(validated_data)


class IsEditableField(serializers.ReadOnlyField):
    """Read-only ``is_editable`` from the model's edit_policy (ADR-0091)."""

    def __init__(self, **kwargs):
        super().__init__(source="*", **kwargs)

    def to_representation(self, instance):
        return is_editable(instance)


class FrozenFieldsField(serializers.ReadOnlyField):
    """Fields the form must disable because the record already has history (ADR-0091).

    Requires the viewset queryset to go through ``annotate_edit_usage``.
    """

    def __init__(self, **kwargs):
        super().__init__(source="*", **kwargs)

    def to_representation(self, instance):
        return frozen_fields(instance)


class EditLockField(serializers.ReadOnlyField):
    """Read-only ``edit_lock`` of the record (ADR-0170): lock, reason, mutable fields, deletability."""

    def __init__(self, **kwargs):
        super().__init__(source="*", **kwargs)

    def to_representation(self, instance):
        return edit_lock(instance)


class EditLockDetailMixin:
    """Adds ``edit_lock`` only on the record's own actions (ADR-0170): the entity drawer reads the detail.

    Lists, custom collection actions and nested use (no view in context) never carry it, so a policy
    whose ``is_locked`` reads relations cannot turn into one query per row.
    """

    edit_lock_enabled = True
    EDIT_LOCK_ACTIONS = frozenset({"retrieve", "create", "update", "partial_update"})

    def get_fields(self):
        fields = super().get_fields()
        action = getattr(self.context.get("view"), "action", None)
        if self.edit_lock_enabled and action in self.EDIT_LOCK_ACTIONS:
            fields["edit_lock"] = EditLockField()
        return fields

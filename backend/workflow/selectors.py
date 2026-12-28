from collections import defaultdict


def attach_targets(items, user):
    """Deja en `resolved_target` el registro de cada tarea o aviso (ADR-0262):
    `{label, id, display_id, reference}`.

    `display_id` es el código visible ("OCS-4") y `reference` lo que ayuda a reconocerlo (su
    proveedor); esta última exige que `user` pueda ver el tipo de registro. Hace una consulta por
    tipo, no por fila. Un registro que ya no existe conserva solo `label` e `id`.
    """
    from core.documents.refs import display_id_for, reference_for, reference_paths
    from core.documents.types import DocumentTypeRegistry

    items = list(items)
    refs = [item.target_ref() for item in items]
    ids_by_label = defaultdict(set)
    for ref in refs:
        if ref:
            ids_by_label[ref["label"]].add(ref["id"])

    resolved = {}
    for label, ids in ids_by_label.items():
        queryset = DocumentTypeRegistry.queryset_for(label)
        if queryset is None:
            continue
        can_view = user.has_perm(DocumentTypeRegistry.view_permission(label))
        paths = reference_paths(label, queryset.model) if can_view else []
        if paths:
            queryset = queryset.select_related(*(path.replace(".", "__") for path in paths))
        for obj in queryset.filter(pk__in=ids):
            resolved[(label, obj.pk)] = {
                "display_id": display_id_for(label, obj),
                "reference": reference_for(label, obj) if can_view else None,
            }

    for item, ref in zip(items, refs, strict=True):
        item.resolved_target = (
            {**ref, **resolved.get((ref["label"], ref["id"]), {})} if ref else None
        )
    return items


class NotificationSelector:
    @staticmethod
    def get_queryset_for_user(user):
        from .models import Notification

        return Notification.objects.filter(user=user)

    @staticmethod
    def unread_count_for_user(user):
        return NotificationSelector.get_queryset_for_user(user).filter(read=False).count()


class TaskSelectorExt:
    @staticmethod
    def get_queryset_for_user(user):
        from django.db.models import Q

        from .models import Task

        qs = Task.objects.select_related(
            "assigned_to", "assigned_group", "created_by", "completed_by"
        ).prefetch_related("attachments__user", "events__user")
        if user.is_superuser:
            return qs
        q = (
            Q(assigned_to=user)
            | Q(assigned_group__in=user.groups.all())
            | Q(category="TASK", assigned_to__isnull=True, assigned_group__isnull=True)
            | Q(created_by=user)
        )
        return qs.filter(q).distinct()

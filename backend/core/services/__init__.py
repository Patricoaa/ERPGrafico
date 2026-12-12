import re
from contextlib import contextmanager
from decimal import Decimal
from typing import TYPE_CHECKING

from django.contrib.contenttypes.models import ContentType
from django.db import models, transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from core.permissions import Roles

from .core_service import CoreService
from .selectors import CoreSelector

if TYPE_CHECKING:
    from django.contrib.auth.models import Group


class SequenceService:
    """
    Numeración correlativa de documentos (OV-000001, OC-000001…) sobre un contador por modelo.

    El contador se bloquea hasta que confirma la transacción que numera: no hay dos documentos con
    el mismo número ni huecos por una operación revertida (ADR-0188).
    """

    @staticmethod
    @transaction.atomic
    def get_next_number(model_class, field_name="number", padding=6, year_prefix=False):
        """Entrega y consume el siguiente número. Use `numbering` desde el `save()` de un modelo."""
        from core.models import DocumentSequence

        prefix = f"{timezone.now().year}-" if year_prefix else ""
        key = f"{model_class._meta.label_lower}.{field_name}:{prefix}"
        sequence, _created = DocumentSequence.objects.select_for_update().get_or_create(
            key=key,
            defaults={
                "last_number": lambda: SequenceService._highest_existing(
                    model_class, field_name, prefix
                )
            },
        )

        value = sequence.last_number
        while True:
            value += 1
            candidate = f"{prefix}{str(value).zfill(padding)}"
            # Un código escrito a mano o importado se salta; si no, el contador chocaría para siempre.
            if not model_class._base_manager.filter(**{field_name: candidate}).exists():
                break

        sequence.last_number = value
        sequence.save(update_fields=["last_number", "updated_at"])
        return candidate

    @staticmethod
    @contextmanager
    def numbering(instance, model_class, field_name="number", **options):
        """
        Envuelve el guardado de un documento: le asigna número si no tiene, en la misma transacción
        que la inserción. Si el guardado falla, la instancia queda sin número.
        """
        previous = getattr(instance, field_name)
        if previous:
            yield
            return
        try:
            with transaction.atomic():
                setattr(
                    instance,
                    field_name,
                    SequenceService.get_next_number(model_class, field_name, **options),
                )
                yield
        except Exception:
            setattr(instance, field_name, previous)
            raise

    @staticmethod
    def _highest_existing(model_class, field_name, prefix):
        """El mayor número ya usado: con prefijo, entre los de ese año; sin él, entre los que no llevan año."""
        highest = 0
        for value in model_class._base_manager.values_list(field_name, flat=True).iterator():
            value = str(value or "")
            if prefix:
                if not value.startswith(prefix):
                    continue
            elif re.match(r"\d{4}-", value):
                continue
            digits = re.search(r"\d+$", value)
            if digits:
                highest = max(highest, int(digits.group()))
        return highest

    @staticmethod
    def format_number(prefix, number):
        """Helper to format a number with a prefix if needed"""
        return f"{prefix}{number}"


class BaseNoteService:
    @staticmethod
    def get_accounting_settings(error_message="Debe configurar la contabilidad primero."):
        """Obtiene la configuración contable global (Singleton) o levanta ValidationError."""
        from accounting.models import AccountingSettings

        settings = AccountingSettings.get_solo()
        if not settings:
            raise ValidationError(error_message)
        return settings

    @staticmethod
    def resolve_original_invoice(
        order, original_invoice_id=None, extra_dte_types=None, required=False
    ):
        """
        Localiza la factura o boleta original asociada a la orden para la emisión de notas.
        Soporta búsqueda por ID explícito o fallback a facturas primarias de la orden.
        """
        from billing.models import Invoice

        if original_invoice_id:
            inv = Invoice.objects.filter(id=original_invoice_id).first()
            if inv:
                return inv

        types = [
            Invoice.DTEType.FACTURA,
            Invoice.DTEType.FACTURA_EXENTA,
            Invoice.DTEType.BOLETA,
            Invoice.DTEType.BOLETA_EXENTA,
        ]
        if extra_dte_types:
            types.extend(extra_dte_types)

        inv = order.invoices.filter(dte_type__in=types).first()
        if not inv and required:
            raise ValidationError("No se encontró factura/boleta original para crear la nota.")
        return inv

    @staticmethod
    def create_document_note(
        order,
        note_type,
        amount_net,
        amount_tax,
        document_number,
        document_attachment=None,
        partner_name=None,
        receivable_account=None,
        payable_account=None,
        revenue_account=None,
        tax_account=None,
        inventory_account=None,
        date=None,
    ):
        """
        Base logic for creating Credit/Debit Notes and their corresponding Accounting Entries.
        """
        from accounting.models import JournalEntry, JournalItem
        from accounting.services import JournalEntryService
        from billing.models import Invoice

        total_amount = amount_net + amount_tax
        doc_date = date or timezone.localdate()

        # 1. Create Invoice Record
        invoice_data = {
            "dte_type": note_type,
            "number": document_number,
            "document_attachment": document_attachment,
            "date": doc_date,
            "total_net": amount_net,
            "total_tax": amount_tax,
            "total": total_amount,
            "status": Invoice.Status.POSTED,
        }

        invoice_field = order.totals_strategy.invoice_field
        invoice_data[invoice_field] = order

        invoice = Invoice.objects.create(**invoice_data)

        # 2. Accounting Entry
        from accounting.glosa_builder import GlosaBuilder

        action = (
            GlosaBuilder.NOTA_CREDITO
            if note_type == Invoice.DTEType.NOTA_CREDITO
            else GlosaBuilder.NOTA_DEBITO
        )
        description = GlosaBuilder.build(
            action, invoice.display_id, partner_name or "", total_amount
        )
        entry = JournalEntry.objects.create(
            date=doc_date,
            description=description,
            reference=f"NOTE-{invoice.id}",
            status=JournalEntry.State.DRAFT,
            source_content_type=ContentType.objects.get_for_model(invoice._meta.model),
            source_object_id=invoice.id,
        )

        return invoice, entry


class ActionLoggingService:
    @staticmethod
    def log_action(
        user, action_type, description, request=None, metadata=None, entity_type="", entity_id=None
    ):
        from core.models import ActionLog

        ip_address = None
        if request:
            x_forwarded_for = request.META.get("HTTP_X_FORWARDED_FOR")
            if x_forwarded_for:
                ip_address = x_forwarded_for.split(",")[0]
            else:
                ip_address = request.META.get("REMOTE_ADDR")

        return ActionLog.objects.create(
            user=user,
            action_type=action_type,
            description=description,
            ip_address=ip_address,
            metadata=metadata or {},
            entity_type=entity_type or "",
            entity_id=entity_id,
        )

    @staticmethod
    def log_failed_login(username, request):
        from core.models import ActionLog, User

        u = User.objects.filter(username=username).first()
        ActionLoggingService.log_action(
            user=u,
            action_type=ActionLog.Type.SECURITY,
            description=f"Fallo login '{username}'.",
            request=request,
        )

    @staticmethod
    def log_successful_login(username, request):
        from core.models import ActionLog, User

        u = User.objects.filter(username=username).first()
        if u:
            ActionLoggingService.log_action(
                user=u,
                action_type=ActionLog.Type.LOGIN,
                description=f"Login {u.username}",
                request=request,
            )


class GroupService:
    """Guards for role (Group) mutations."""

    SYSTEM_ROLES = frozenset({Roles.SYSTEM_ADMIN})

    @classmethod
    def _is_system(cls, group) -> bool:
        """Return True if the group is a system group.

        Uses profile.is_system when a profile exists; falls back to name-based check.
        """
        try:
            return group.profile.is_system
        except AttributeError:
            return group.name in cls.SYSTEM_ROLES

    @classmethod
    def validate_mutable(cls, group, new_name=None):
        """Block deletion (new_name None) or renaming of system roles."""
        if not cls._is_system(group):
            return
        if new_name is None:
            raise ValidationError(
                {"detail": f"El rol del sistema '{group.name}' no puede eliminarse."}
            )
        if new_name != group.name:
            raise ValidationError(
                {"detail": f"El rol del sistema '{group.name}' no puede renombrarse."}
            )

    @classmethod
    def create(cls, name: str, kind: str = "TEAM", description: str = "") -> "Group":
        """Create a Group and its GroupProfile atomically.

        The post_save signal on Group auto-creates a TEAM GroupProfile.
        We update that profile (or create one if missing) to the requested kind/description.
        """
        from django.contrib.auth.models import Group
        from django.db import transaction

        from core.models import GroupProfile

        with transaction.atomic():
            group = Group.objects.create(name=name)
            # The post_save signal may have already created a TEAM profile; update it.
            updated = GroupProfile.objects.filter(group=group).update(
                kind=kind,
                description=description,
            )
            # Ensure a profile exists even if the signal didn't fire (e.g. in migrations)
            if not updated:
                GroupProfile.objects.create(group=group, kind=kind, description=description)
        # Refresh the group to clear the ORM-cached profile from the signal
        group.refresh_from_db()
        # Reload the profile from DB (clears related-object cache)
        try:
            del group.__dict__["profile"]
        except KeyError:
            pass
        return group


class UserService:
    """
    Operaciones de ciclo de vida del usuario (seguridad, acceso).

    Centraliza mutaciones de User que antes estaban directamente en las vistas
    ChangePasswordView y UserViewSet.
    """

    @staticmethod
    def change_password(*, user, new_password: str, request=None) -> None:
        """
        Cambia la contraseña del usuario y registra la acción en el audit log.

        Reemplaza ``user.set_password(); user.save()`` + ``ActionLoggingService.log_action``
        que estaban en ``ChangePasswordView.post``.
        """
        from core.models import ActionLog

        user.set_password(new_password)
        user.save(update_fields=["password"])

        ActionLoggingService.log_action(
            user=user,
            action_type=ActionLog.Type.SECURITY,
            description=f"Usuario {user.username} cambió su contraseña.",
            request=request,
        )

    @staticmethod
    def deactivate(*, user, deactivated_by=None, request=None) -> None:
        """
        Desactiva un usuario en lugar de eliminarlo (soft-delete de seguridad).

        Reemplaza ``instance.is_active = False; instance.save()`` + log que estaban
        en ``UserViewSet.destroy``.

        Guard: impide desactivar al último superuser activo del sistema.
        """
        from django.db import transaction

        from core.models import ActionLog

        with transaction.atomic():
            locked = type(user).objects.select_for_update().get(pk=user.pk)
            if locked.is_superuser and locked.is_active:
                remaining = (
                    type(user)
                    .objects.filter(is_superuser=True, is_active=True)
                    .exclude(pk=locked.pk)
                    .count()
                )
                if remaining == 0:
                    raise ValidationError(
                        "No se puede desactivar al último superuser activo del sistema. "
                        "Cree o active otro superuser antes de continuar."
                    )
            locked.is_active = False
            locked.save(update_fields=["is_active"])

        ActionLoggingService.log_action(
            user=deactivated_by or user,
            action_type=ActionLog.Type.SECURITY,
            description=f"Usuario {user.username} fue desactivado (Baja de sistema) en lugar de eliminado para trazabilidad.",
            request=request,
            metadata={"target_user_id": user.id, "target_username": user.username},
        )

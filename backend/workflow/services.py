import logging
from decimal import Decimal
from typing import TYPE_CHECKING

from django.core.exceptions import ObjectDoesNotExist
from django.db import transaction
from django.utils import timezone

from core.documents import DocumentTypeRegistry
from workflow.approval_policies import document_type_candidates, document_type_label_candidates
from workflow.models import (
    ApprovalPolicy,
    Notification,
    NotificationRule,
    Task,
    TaskAssignmentRule,
    TaskEvent,
    Transition,
)

logger = logging.getLogger(__name__)

if TYPE_CHECKING:
    from .models import Comment

_sod_log = logging.getLogger("workflow.sod")


class WorkflowService:
    """
    Central service to handle business logic for Workflows.
    """

    @staticmethod
    def log_transition(instance, transition: str, user=None, reason: str = "") -> Transition:
        """
        Registra una transición de ciclo de vida (cancel/annul/purge) en el
        audit log append-only. `instance` es el documento afectado.
        """
        meta = instance._meta
        return Transition.objects.create(
            entity_type=f"{meta.app_label}.{meta.model_name}",
            entity_id=instance.pk,
            transition=transition,
            user=user if getattr(user, "pk", None) else None,
            reason=reason or "",
        )

    @staticmethod
    def get_assignee_for_task_type(task_type):
        """
        Finds the user or group assigned to this task type.
        Returns dict with keys 'user', 'group' or None.
        """
        try:
            rule = TaskAssignmentRule.objects.get(task_type=task_type)
            return {"user": rule.assigned_user, "group": rule.assigned_group}
        except TaskAssignmentRule.DoesNotExist:
            return None

    @staticmethod
    def is_designated(user, assigned_user, assigned_group) -> bool:
        """La persona asignada manda sobre el grupo, igual que al crear la tarea."""
        if assigned_user:
            return assigned_user == user
        return bool(assigned_group) and user.groups.filter(pk=assigned_group.pk).exists()

    @staticmethod
    def can_approve(task_type, user) -> bool:
        """Decide la regla de Configuración > Aprobaciones, no el rol (ADR-0108, enmienda)."""
        if user.is_superuser:
            return True
        rule = WorkflowService.get_assignee_for_task_type(task_type)
        return bool(rule) and WorkflowService.is_designated(user, rule["user"], rule["group"])

    @staticmethod
    def enforce_direct_approval_policy(*, document_type, amount, creator, user):
        """Apply document policy to an explicitly authorized inline approval."""
        from rest_framework.exceptions import PermissionDenied

        candidates = document_type_label_candidates(document_type)
        policies = {
            policy.document_type: policy
            for policy in ApprovalPolicy.objects.filter(document_type__in=candidates)
        }
        policy = next((policies[key] for key in candidates if key in policies), None)
        if policy is None:
            return
        if policy.min_amount is not None and (
            amount is None or Decimal(str(amount)) <= policy.min_amount
        ):
            return
        if policy.required_permission and not user.has_perm(policy.required_permission):
            raise PermissionDenied(
                f"Necesitas el permiso '{policy.required_permission}' para aprobar este documento."
            )
        if policy.forbid_self_approval and creator and creator == user:
            raise PermissionDenied(
                "La política prohíbe la auto-aprobación para este tipo de documento."
            )
        if policy.approvals_required > 1:
            raise PermissionDenied(
                "La política requiere aprobaciones de varias personas; solicita una aprobación desde la bandeja."
            )

    @staticmethod
    @transaction.atomic
    def create_task(
        task_type,
        title,
        description,
        content_object=None,
        priority=Task.Priority.MEDIUM,
        created_by=None,
        data=None,
        category=Task.Category.APPROVAL,
    ):
        """
        Creates a new task.
        If rule specifies a user, assigned_to is set.
        If rule specifies a group, assigned_group FK is set (Pool Assignment).

        category: APPROVAL (default) for workflow approvals, TASK for operational tasks
        """
        assignee_info = WorkflowService.get_assignee_for_task_type(task_type)
        assigned_user = None
        candidate_group = None

        if assignee_info:
            assigned_user = assignee_info.get("user")
            candidate_group = assignee_info.get("group")  # Group FK object or None

        task_data = data or {}

        task = Task.objects.create(
            title=title,
            description=description,
            task_type=task_type,
            priority=priority,
            created_by=created_by,
            assigned_to=assigned_user,
            assigned_group=candidate_group if not assigned_user else None,
            content_object=content_object,
            data=task_data,
            category=category,
        )

        if assigned_user:
            WorkflowService.notify_assignment(task)
        elif candidate_group:
            WorkflowService.notify_group_assignment(task, candidate_group)

        return task

    @staticmethod
    def handle_task_update(task, old_status):
        if old_status == task.status:
            return

        is_credit_pos = (
            task.category == Task.Category.APPROVAL and task.task_type == "CREDIT_POS_REQUEST"
        )

        if task.status == Task.Status.COMPLETED and is_credit_pos and task.created_by:
            # Preferir draft_id de nivel superior (Task 2+); fallback al path legacy
            draft_id = (task.data or {}).get("draft_id") or (task.data or {}).get(
                "request_data", {}
            ).get("draft_id")
            link = f"/sales/pos?draftId={draft_id}" if draft_id else "/sales/pos"
            WorkflowService.send_notification(
                notification_type="POS_CREDIT_APPROVAL",
                creator=task.created_by,
                title=f"Aprobación de Crédito Completada: {task.title}",
                message="La solicitud de crédito ha sido aprobada y está lista para ser procesada en el POS.",
                link=link,
                level=Notification.Type.SUCCESS,
            )

        elif task.status in [Task.Status.REJECTED, Task.Status.CANCELLED] and is_credit_pos:
            # Limpiar protección del borrador para que sea elegible a eliminación
            draft_id = (task.data or {}).get("draft_id")
            if draft_id:
                try:
                    with transaction.atomic():
                        from sales.models import DraftCart

                        DraftCart.objects.filter(id=draft_id).update(has_pending_approval=False)
                except Exception:
                    # El borrador queda protegido hasta la limpieza manual
                    logger.exception("No se pudo liberar el borrador %s", draft_id)

            if task.created_by:
                WorkflowService.send_notification(
                    notification_type="POS_CREDIT_APPROVAL",
                    creator=task.created_by,
                    title=f"Aprobación de Crédito Rechazada: {task.title}",
                    message="La solicitud de crédito para el POS ha sido rechazada.",
                    link="/sales/pos",
                    level=Notification.Type.ERROR,
                )

    @staticmethod
    def finalize_task_completion(*, task: "Task", completed_by) -> None:
        """
        Persiste el usuario y timestamp de completado de una tarea.

        Reemplaza el ``task.save(update_fields=["completed_by", "completed_at"])``
        que antes vivía directamente en ``TaskViewSet.perform_update``.
        """
        task.completed_by = completed_by
        task.completed_at = timezone.now()
        task.save(update_fields=["completed_by", "completed_at"])

    @staticmethod
    def ensure_can_decide(task, user) -> None:
        """Basta con estar asignado a la tarea; el resto necesita el permiso general."""
        from rest_framework.exceptions import PermissionDenied

        if not (
            WorkflowService.is_designated(user, task.assigned_to, task.assigned_group)
            or user.has_perm("workflow.change_task")
        ):
            raise PermissionDenied("No tienes permisos para decidir sobre esta tarea.")

    @staticmethod
    def _ensure_task_decision_permission(task, user):
        from rest_framework.exceptions import PermissionDenied

        if not user.is_superuser:
            if task.assigned_to and task.assigned_to != user:
                raise PermissionDenied(
                    "No tienes permisos para completar esta tarea asignada a otro usuario."
                )
            if task.assigned_group and not user.groups.filter(id=task.assigned_group_id).exists():
                raise PermissionDenied(
                    f"No tienes permisos para completar esta tarea. Debes pertenecer al grupo '{task.assigned_group.name}'."
                )
            if (
                task.category == Task.Category.APPROVAL
                and not task.assigned_to
                and not task.assigned_group
            ):
                raise PermissionDenied("La aprobación no tiene responsable asignado.")
        if task.required_permission and not user.has_perm(task.required_permission):
            raise PermissionDenied(
                f"Necesitas el permiso '{task.required_permission}' para completar la tarea."
            )

    @staticmethod
    @transaction.atomic
    def complete_task(task, user, notes=None, files=None, confirmations=None, nextcloud_refs=None):
        from rest_framework.exceptions import PermissionDenied

        task = (
            Task.objects.select_for_update(of=("self",))
            .select_related("assigned_to", "assigned_group", "created_by")
            .get(pk=task.pk)
        )
        if task.category == Task.Category.TASK and task.task_type.startswith("HUB_"):
            raise ValueError(
                "Las tareas de etapa del HUB se completan "
                "automáticamente al finalizar la etapa correspondiente."
            )
        if task.status not in [Task.Status.PENDING, Task.Status.IN_PROGRESS]:
            raise ValueError("Solo se pueden aprobar tareas pendientes o en curso.")
        WorkflowService._ensure_task_decision_permission(task, user)

        task._sod_warnings = []
        if task.category == Task.Category.APPROVAL and task.created_by and task.created_by == user:
            task._sod_warnings.append("self_approval")
            _sod_log.warning("SoD: self-approval by user=%s on task=%s", user.pk, task.pk)

        # ApprovalPolicy enforcement
        content_obj = task.content_object
        task_data = task.data or {}
        approvals_required = 1
        policy_candidates = (
            document_type_candidates(content_obj)
            if content_obj is not None
            else document_type_label_candidates(task_data.get("document_type", ""))
            if task_data.get("document_type")
            else []
        )
        if task.category == Task.Category.APPROVAL and policy_candidates:
            policies = ApprovalPolicy.objects.filter(document_type__in=policy_candidates)
            policy_by_type = {item.document_type: item for item in policies}
            policy = next(
                (policy_by_type[key] for key in policy_candidates if key in policy_by_type),
                None,
            )
            if policy is not None and policy.min_amount is not None:
                amount = (
                    getattr(content_obj, "total", None)
                    if content_obj is not None
                    else task_data.get("document_total")
                )
                if amount is None or Decimal(str(amount)) <= policy.min_amount:
                    policy = None
            if policy is not None:
                approvals_required = policy.approvals_required
                if policy.required_permission and not user.has_perm(policy.required_permission):
                    raise PermissionDenied(
                        f"Necesitas el permiso '{policy.required_permission}' para aprobar este documento."
                    )
                approval_creator = getattr(content_obj, "created_by", None) or task.created_by
                if policy.forbid_self_approval and approval_creator and approval_creator == user:
                    raise PermissionDenied(
                        "La política prohíbe la auto-aprobación para este tipo de documento."
                    )
        latest_reopen_id = (
            TaskEvent.objects.filter(task=task, action=TaskEvent.Action.REOPENED)
            .order_by("-id")
            .values_list("id", flat=True)
            .first()
        )
        approval_events = TaskEvent.objects.filter(
            task=task, action=TaskEvent.Action.COMPLETED, user__isnull=False
        )
        if latest_reopen_id:
            approval_events = approval_events.filter(id__gt=latest_reopen_id)
        approved_user_ids = set(approval_events.values_list("user_id", flat=True))
        if user.pk in approved_user_ids:
            raise ValueError("Ya registraste una aprobación para esta tarea en el ciclo actual.")
        if approvals_required > 1 and not task.assigned_group:
            raise ValueError(
                "La política requiere varias aprobaciones; asigna la tarea a un grupo."
            )
        approvals_received = len(approved_user_ids) + 1

        # The linked object may demand evidence / confirmations for this approval
        # (e.g. a work order whose design must be approved by the client).
        confirmations = {k: bool(v) for k, v in (confirmations or {}).items()}
        requirements_of = getattr(task.content_object, "approval_requirements", None)
        requirements = requirements_of(task.task_type) if callable(requirements_of) else {}
        for key, message in requirements.items():
            if key == "evidence":
                satisfied = bool(files) or bool(nextcloud_refs) or task.attachments.exists()
            elif key == "comment":
                satisfied = bool((notes or "").strip())
            else:
                satisfied = confirmations.get(key, False)
            if not satisfied:
                raise ValueError(message)

        old_status = task.status
        is_complete = approvals_received >= approvals_required
        task.status = Task.Status.COMPLETED if is_complete else Task.Status.PENDING
        task.completed_at = timezone.now() if is_complete else None
        task.completed_by = user if is_complete else None
        if notes and is_complete:
            task.notes = notes
        if confirmations:
            task.data = {**(task.data or {}), "confirmations": confirmations}
        task.save()

        attachment_ids = []
        if files or nextcloud_refs:
            from core.services.attachments import attach

            created = attach(task, user, files=files or (), nextcloud_refs=nextcloud_refs or ())
            attachment_ids = [attachment.id for attachment in created]

        TaskEvent.objects.create(
            task=task,
            action=TaskEvent.Action.COMPLETED,
            user=user,
            notes=notes or "",
            attachment_ids=attachment_ids,
            confirmations=confirmations,
        )

        if is_complete:
            WorkflowService.handle_task_update(task, old_status)
        task.approvals_received = approvals_received
        task.approvals_required = approvals_required
        return task

    @staticmethod
    @transaction.atomic
    def reject_task(*, task: "Task", user, notes=None):
        task = (
            Task.objects.select_for_update(of=("self",))
            .select_related("assigned_to", "assigned_group", "created_by")
            .get(pk=task.pk)
        )
        if task.category != Task.Category.APPROVAL:
            raise ValueError("Solo se pueden rechazar tareas de aprobación.")
        if task.status not in [Task.Status.PENDING, Task.Status.IN_PROGRESS]:
            raise ValueError("Solo se pueden rechazar tareas pendientes o en curso.")
        WorkflowService._ensure_task_decision_permission(task, user)
        old_status = task.status
        task.status = Task.Status.REJECTED
        task.completed_at = timezone.now()
        task.completed_by = user
        if notes:
            task.notes = notes
        task.save()
        TaskEvent.objects.create(
            task=task,
            action=TaskEvent.Action.REJECTED,
            user=user,
            notes=notes or "",
        )
        WorkflowService.handle_task_update(task, old_status)
        return task

    # --- HUB Stage Tasks ---

    HUB_STAGES = [
        ("origin", "Origen (Confirmación)"),
        ("logistics", "Despacho / Recepción"),
        ("billing", "Facturación"),
        ("treasury", "Tesorería"),
    ]

    HUB_STAGE_TASK_TYPES = {
        "origin": "HUB_ORIGIN",
        "logistics": "HUB_LOGISTICS",
        "billing": "HUB_BILLING",
        "treasury": "HUB_TREASURY",
    }

    # Recurring F29 Tasks
    F29_CREATE = "F29_CREATE"
    F29_PAY = "F29_PAY"
    PERIOD_CLOSE = "PERIOD_CLOSE"

    @staticmethod
    def is_hub_stage_complete(order, stage_key):
        """
        Calculates ground truth for a HUB stage completion.
        Supports SaleOrder, PurchaseOrder and Invoice (NC/ND).
        """
        if getattr(order, "status", None) == "CANCELLED":
            return True

        from billing.models import Invoice

        is_invoice = isinstance(order, Invoice)

        if stage_key == "origin":
            if is_invoice:
                # NC/ND are themselves the source of the hub, origin is always complete
                return True
            # Origin is complete once confirmed (not DRAFT)
            return getattr(order, "status", "DRAFT") != "DRAFT"

        if stage_key == "logistics":
            if is_invoice:
                # For invoices, look at cached statuses or stock moves
                if getattr(order, "order_delivery_status", None) == "DELIVERED":
                    return True
                if getattr(order, "po_receiving_status", None) == "RECEIVED":
                    return True

                # Check for related returns (Credit Notes usually link here)
                sale_returns = getattr(order, "sale_returns", None)
                if sale_returns and sale_returns.filter(status="CONFIRMED").exists():
                    return True
                purchase_returns = getattr(order, "purchase_returns", None)
                if purchase_returns and purchase_returns.filter(status="CONFIRMED").exists():
                    return True

                # Check for supplemental logistics (Debit Notes usually link here)
                sale_deliveries = getattr(order, "sale_deliveries", None)
                if sale_deliveries and sale_deliveries.filter(status="CONFIRMED").exists():
                    return True
                purchase_receipts = getattr(order, "purchase_receipts", None)
                if purchase_receipts and purchase_receipts.filter(status="CONFIRMED").exists():
                    return True

                return False

            # SaleOrder delivery
            delivery_status = getattr(order, "delivery_status", None)
            if delivery_status is not None:
                return delivery_status == "DELIVERED"

            # PurchaseOrder receiving
            receiving_status = getattr(order, "receiving_status", None)
            if receiving_status is not None:
                return receiving_status == "RECEIVED"
            return False

        if stage_key == "billing":
            if is_invoice:
                # For a Note (NC/ND), billing is complete when it has a real folio
                # Internal IDs like '#1' are not considered completed folios
                order_number = getattr(order, "number", None)
                return bool(
                    order_number
                    and order_number != "Draft"
                    and not str(order_number).startswith("#")
                )

            # Factura emitida (POSTED) con folio. ADR-0084: el pago no cambia el estado.
            BILLED_STATUSES = ["POSTED"]
            invoices = getattr(order, "invoices", None)
            if invoices is not None:
                return invoices.filter(status__in=BILLED_STATUSES).exclude(number="").exists()
            purchase_invoices = getattr(order, "purchase_invoices", None)
            if purchase_invoices is not None:
                return (
                    purchase_invoices.filter(status__in=BILLED_STATUSES).exclude(number="").exists()
                )
            return False

        if stage_key == "treasury":
            # Check if PAID status and no pending registration for Card/Transfer
            is_paid = getattr(order, "payment_status", None) == "PAID"

            # Additional check: if zero pending amount
            if not is_paid and hasattr(order, "pending_amount"):
                try:
                    pending_amount = getattr(order, "pending_amount", 1)
                    is_paid = float(pending_amount) <= 0.01
                except (TypeError, ValueError):
                    pass

            if not is_paid:
                return False

            payments = getattr(order, "payments", None)
            if payments is not None:
                return True
            return True

        return False

    @staticmethod
    @transaction.atomic
    def sync_hub_tasks(order):
        """
        Centralized method to ensure HUB tasks match the actual order state.
        Ensures tasks exist and their status (Pending/Completed) is correct.
        """
        from django.contrib.contenttypes.models import ContentType

        # 1. Ensure tasks exist (reusing create_hub_stage_tasks logic)
        from billing.models import Invoice

        order_type = "sale"

        if isinstance(order, Invoice):
            # For invoices, determine type from order references or contact
            if order.purchase_order or (order.dte_type and "PURCHASE" in order.dte_type):
                order_type = "purchase"
            elif order.sale_order:
                order_type = "sale"
            elif (
                order.contact
                and hasattr(order.contact, "is_supplier")
                and order.contact.is_supplier
            ):
                order_type = "purchase"
        elif hasattr(order, "supplier_id") or hasattr(order, "supplier"):
            order_type = "purchase"

        WorkflowService.create_hub_stage_tasks(order, order_type)

        # 2. Re-evaluate all HUB tasks for this object
        content_type = ContentType.objects.get_for_model(order)
        tasks = Task.objects.filter(
            content_type=content_type,
            object_id=order.pk,
            task_type__in=WorkflowService.HUB_STAGE_TASK_TYPES.values(),
        )

        # Build inversion map
        type_to_stage = {v: k for k, v in WorkflowService.HUB_STAGE_TASK_TYPES.items()}

        for task in tasks:
            stage_key = type_to_stage.get(task.task_type)
            if not stage_key:
                continue

            should_be_complete = WorkflowService.is_hub_stage_complete(order, stage_key)

            if should_be_complete and task.status != Task.Status.COMPLETED:
                task.status = Task.Status.COMPLETED
                task.completed_at = task.completed_at or timezone.now()
                task.save()
            elif not should_be_complete and task.status == Task.Status.COMPLETED:
                # Revert to pending if no longer complete (e.g. invoice deleted)
                task.status = Task.Status.PENDING
                task.completed_at = None
                task.save()

    @staticmethod
    def create_draft_purchase_order_task(order):
        """
        Creates only the HUB_ORIGIN task for a DRAFT purchase order.
        Called when a purchase order is created in DRAFT state
        (e.g. from replenishment proposals / subscriptions) so the
        assigned user knows they need to complete or delete it.
        The remaining 3 HUB tasks (logistics, billing, treasury) will
        be created later via sync_hub_tasks when the order is confirmed.
        """
        from django.contrib.contenttypes.models import ContentType

        content_type = ContentType.objects.get_for_model(order)

        # Avoid duplicates
        already_exists = Task.objects.filter(
            content_type=content_type,
            object_id=order.pk,
            task_type="HUB_ORIGIN",
        ).exists()
        if already_exists:
            return

        order_label = order.display_id
        contact_name = ""
        try:
            if hasattr(order, "supplier") and order.supplier:
                contact_name = str(order.supplier.name)
        except (AttributeError, ObjectDoesNotExist):
            pass

        order_total = float(order.total) if hasattr(order, "total") else 0

        WorkflowService.create_task(
            task_type="HUB_ORIGIN",
            title=f"Origen (Confirmación): {order_label}",
            description=f"OC en borrador pendiente de completar o eliminar: {order_label}.",
            content_object=order,
            priority=Task.Priority.MEDIUM,
            data={
                "stage": "origin",
                "order_type": "purchase",
                "order_number": str(order.number),
                "contact_name": contact_name,
                "order_total": order_total,
                "is_draft": True,
            },
            category=Task.Category.TASK,
        )

    @staticmethod
    def create_hub_stage_tasks(order, order_type):
        """
        Ensures the 4 HUB tasks are created for an order.
        """
        from django.contrib.contenttypes.models import ContentType

        content_type = ContentType.objects.get_for_model(order)

        # Get existing to avoid duplicates
        existing = set(
            Task.objects.filter(
                content_type=content_type,
                object_id=order.pk,
                task_type__in=WorkflowService.HUB_STAGE_TASK_TYPES.values(),
            ).values_list("task_type", flat=True)
        )

        from billing.models import Invoice
        from core.prefix_registry import EntityPrefix

        is_invoice = isinstance(order, Invoice)
        prefix = ""
        doc_num = str(order.number)

        if is_invoice:
            # Map DTE type to prefix
            if order.dte_type == "NOTA_CREDITO":
                prefix = EntityPrefix.NOTA_CREDITO
            elif order.dte_type == "NOTA_DEBITO":
                prefix = EntityPrefix.NOTA_DEBITO
            elif order.dte_type == "BOLETA":
                prefix = EntityPrefix.INVOICE_BOLETA
            else:
                prefix = EntityPrefix.INVOICE_FACTURA

            # Notes often start in Hub as draft, use ID if number not yet available
            doc_num = order.number if (order.number and order.number != "Draft") else f"#{order.id}"
            order_label = f"{prefix}-{doc_num}"
        else:
            prefix = (
                EntityPrefix.SALE_ORDER if order_type == "sale" else EntityPrefix.PURCHASE_ORDER
            )
            order_label = f"{prefix}-{order.number}"
            # Default labels
        contact_name = ""
        try:
            if order_type == "sale" and hasattr(order, "customer"):
                contact_name = str(order.customer.name) if order.customer else ""
            elif order_type == "purchase" and hasattr(order, "supplier"):
                contact_name = str(order.supplier.name) if order.supplier else ""
        except (AttributeError, ObjectDoesNotExist):
            pass

        order_total = float(order.total) if hasattr(order, "total") else 0

        # Determine the relevant date (delivery_date for sales, receipt_date for purchases)
        order_delivery_date = ""
        if hasattr(order, "delivery_date") and order.delivery_date:
            order_delivery_date = str(order.delivery_date)
        elif hasattr(order, "receipt_date") and order.receipt_date:
            order_delivery_date = str(order.receipt_date)

        for stage_key, stage_name in WorkflowService.HUB_STAGES:
            task_type = WorkflowService.HUB_STAGE_TASK_TYPES[stage_key]

            if task_type in existing:
                continue

            # Skip redundant origin stage for invoices (NC/ND)
            if is_invoice and stage_key == "origin":
                continue

            # Use is_hub_stage_complete to set initial status
            is_complete = WorkflowService.is_hub_stage_complete(order, stage_key)

            # Specialized action names for descriptions
            action_name = "Factura"
            if is_invoice:
                if order.dte_type == "NOTA_CREDITO":
                    action_name = "Nota de Crédito"
                elif order.dte_type == "NOTA_DEBITO":
                    action_name = "Nota de Débito"
                elif order.dte_type == "BOLETA":
                    action_name = "Boleta"

            task = WorkflowService.create_task(
                task_type=task_type,
                title=f"{stage_name}: {order_label}",
                description=f"Etapa '{stage_name}' pendiente para {order_label}.",
                content_object=order,
                priority=Task.Priority.MEDIUM,
                data={
                    "stage": stage_key,
                    "order_type": order_type,
                    "order_number": doc_num,
                    "prefix": prefix,
                    "is_invoice": is_invoice,
                    "action_name": action_name,
                    "contact_name": contact_name,
                    "order_total": order_total,
                    "delivery_date": order_delivery_date,
                },
                category=Task.Category.TASK,
            )

            if is_complete:
                task.status = Task.Status.COMPLETED
                task.completed_at = timezone.now()
                task.save()

    @staticmethod
    def complete_periodic_task(task_type, year, month):
        """
        Completes a periodic task (F29_CREATE, F29_PAY, PERIOD_CLOSE)
        for a specific period.
        """
        tasks = Task.objects.filter(
            task_type=task_type,
            status__in=[Task.Status.PENDING, Task.Status.IN_PROGRESS],
            data__year=year,
            data__month=month,
        )
        for task in tasks:
            task.status = Task.Status.COMPLETED
            task.completed_at = timezone.now()
            task.save()

    @staticmethod
    def _task_data(task) -> dict:
        """`data` de una notificación de tarea: su id y, si la tarea es de un documento, ese documento
        como `target` (ADR-0168)."""
        data = {"task_id": task.id}
        target = (
            DocumentTypeRegistry.open_ref_for(task.content_object) if task.content_type_id else None
        )
        if target:
            data["target"] = target
        return data

    @staticmethod
    def notify_group_assignment(task, group):
        """Notify all members of the assigned group about a new pool task."""
        data = WorkflowService._task_data(task)
        for user in group.user_set.all():
            Notification.objects.create(
                user=user,
                title=f"Nueva tarea grupal: {task.title}",
                message=f"Se ha asignado una nueva tarea al grupo {group.name}: {task.description}",
                type=Notification.Type.INFO,
                content_object=task,
                data=data,
                notification_type="TASK_GROUP_ASSIGNMENT",
            )

    @staticmethod
    def notify_assignment(task):
        """
        Creates an in-app notification for the user assigned to the task.
        """
        if task.assigned_to:
            WorkflowService.send_notification(
                notification_type="TASK_ASSIGNMENT",
                title=f"Nueva tarea asignada: {task.title}",
                message=f"Se te ha asignado una nueva tarea: {task.description}",
                content_object=task,
                level=Notification.Type.INFO,
                data=WorkflowService._task_data(task),
            )

    @staticmethod
    def auto_complete_approval_tasks(content_object, user):
        """
        Auto-completes all pending approval tasks for a given object.
        Called during state transitions (e.g., WorkOrder advances to next stage).

        Args:
            content_object: The object (WorkOrder, SaleOrder, etc.) being transitioned
            user: The user performing the transition (for audit trail)
        """
        from django.contrib.contenttypes.models import ContentType
        from django.utils import timezone

        content_type = ContentType.objects.get_for_model(content_object)

        # Find all pending approval tasks for this object
        pending_approvals = Task.objects.filter(
            content_type=content_type,
            object_id=content_object.pk,
            category=Task.Category.APPROVAL,
            status=Task.Status.PENDING,
        )

        for task in pending_approvals:
            task.status = Task.Status.COMPLETED
            task.completed_at = timezone.now()
            task.completed_by = user
            task.save()

            # Notify the assignee (if any) that the task was completed
            # Notifications disabled to focus only on credit approvals and subscription OCS
            pass

    @staticmethod
    def stage_task_type(stage):
        """Approval task type of a work-order stage (MATERIAL_APPROVAL's type has no suffix)."""
        stage = str(stage)
        return f"OT_{stage}" if stage.endswith("_APPROVAL") else f"OT_{stage}_APPROVAL"

    @staticmethod
    def reset_tasks_for_object(content_object, stage_ids=None, user=None):
        """
        Starts a new approval cycle for tasks that were completed or received a partial approval.
        If stage_ids is provided, only tasks matching those stages (via task_type) are reset.
        Each reset is logged as a REOPENED event so the approval history survives it.
        """
        from django.contrib.contenttypes.models import ContentType
        from django.db.models import OuterRef, Q, Subquery

        content_type = ContentType.objects.get_for_model(content_object)

        latest_event_action = (
            TaskEvent.objects.filter(task_id=OuterRef("pk")).order_by("-id").values("action")[:1]
        )
        query = (
            Task.objects.filter(
                content_type=content_type,
                object_id=content_object.pk,
                category=Task.Category.APPROVAL,
            )
            .annotate(latest_event_action=Subquery(latest_event_action))
            .filter(
                Q(status=Task.Status.COMPLETED)
                | Q(status=Task.Status.REJECTED)
                | Q(latest_event_action__in=[TaskEvent.Action.COMPLETED, TaskEvent.Action.REJECTED])
            )
        )

        # We assume OT_STAGE_ID_APPROVAL is the task type pattern
        if stage_ids:
            # Create a list of task types to match
            task_types = [WorkflowService.stage_task_type(stage) for stage in stage_ids]
            query = query.filter(task_type__in=task_types)

        task_ids = list(query.values_list("id", flat=True))
        TaskEvent.objects.bulk_create(
            [
                TaskEvent(task_id=task_id, action=TaskEvent.Action.REOPENED, user=user)
                for task_id in task_ids
            ]
        )
        Task.objects.filter(pk__in=task_ids).update(
            status=Task.Status.PENDING,
            completed_at=None,
            completed_by=None,
        )
        return len(task_ids)

    @staticmethod
    def send_notification(
        notification_type,
        title,
        message,
        link="",
        creator=None,
        content_object=None,
        level=Notification.Type.INFO,
        data=None,
        target=None,
    ):
        """
        Sends notifications based on configured NotificationRules.
        Uses a list to collect notifications and saves them individually to trigger signals.
        """
        # Registro que abre la notificación (ADR-0168): el indicado o el propio `content_object`.
        notification_data = dict(data or {})
        target = target or DocumentTypeRegistry.open_ref_for(content_object)
        if target and "target" not in notification_data:
            notification_data["target"] = target
        notifications_to_create = []

        try:
            rule = NotificationRule.objects.get(notification_type=notification_type)

            # 1. Notify Creator?
            if rule.notify_creator and creator:
                notifications_to_create.append(
                    Notification(
                        user=creator,
                        title=title,
                        message=message,
                        link=link,
                        type=level,
                        content_object=content_object,
                        data=notification_data,
                        notification_type=notification_type,
                    )
                )

            # 2. Notify assigned user?
            if rule.assigned_user:
                notifications_to_create.append(
                    Notification(
                        user=rule.assigned_user,
                        title=title,
                        message=message,
                        link=link,
                        type=level,
                        content_object=content_object,
                        data=notification_data,
                        notification_type=notification_type,
                    )
                )

            # 3. Notify assigned group?
            if rule.assigned_group:
                users = rule.assigned_group.user_set.all()
                for u in users:
                    notifications_to_create.append(
                        Notification(
                            user=u,
                            title=title,
                            message=message,
                            link=link,
                            type=level,
                            content_object=content_object,
                            data=notification_data,
                        )
                    )

        except NotificationRule.DoesNotExist:
            # Fallback for credit approvals if no rule defined: notify creator
            if notification_type == "POS_CREDIT_APPROVAL" and creator:
                notifications_to_create.append(
                    Notification(
                        user=creator,
                        title=title,
                        message=message,
                        link=link,
                        type=level,
                        content_object=content_object,
                        data=notification_data,
                    )
                )
            # Fallback for subscription OC if no rule: notify superusers
            elif notification_type in ("SUBSCRIPTION_OC_CREATED", "SUBSCRIPTION_ENDING"):
                from core.models import User

                superusers = User.objects.filter(is_superuser=True)
                for su in superusers:
                    notifications_to_create.append(
                        Notification(
                            user=su,
                            title=title,
                            message=message,
                            link=link,
                            type=level,
                            content_object=content_object,
                            data=notification_data,
                        )
                    )

        if notifications_to_create:
            # We save them individually so that post_save signals fire for real-time updates.
            for n in notifications_to_create:
                n.save()

    @staticmethod
    def add_comment(*, content_object, user, text: str) -> "Comment":
        """
        Crea un Comment genérico sobre cualquier modelo (WorkOrder, SaleOrder, etc.).

        Centraliza el patrón ``Comment.objects.create(content_type=..., object_id=..., user=..., text=...)``
        que antes se duplicaba en production/views.py y sales/views.py.

        Args:
            content_object: Instancia del modelo al que se adjunta el comentario.
            user: Usuario autor del comentario.
            text: Texto del comentario (debe ser no vacío; validar antes de llamar).

        Returns:
            Instancia ``Comment`` recién creada.
        """
        from django.contrib.contenttypes.models import ContentType

        from workflow.models import Comment

        ct = ContentType.objects.get_for_model(content_object.__class__)
        return Comment.objects.create(
            content_type=ct,
            object_id=content_object.pk,
            user=user,
            text=text,
        )

    @staticmethod
    def mark_notification_read(*, notification: "Notification") -> None:
        notification.read = True
        notification.save(update_fields=["read"])

    @staticmethod
    def mark_all_notifications_read(user):
        from .selectors import NotificationSelector

        NotificationSelector.get_queryset_for_user(user).filter(read=False).update(read=True)

    @staticmethod
    @transaction.atomic
    def finalize_task_update(instance, serializer, user):
        old_status = instance.status
        updated_task = serializer.save()
        if old_status != updated_task.status and updated_task.status in [
            "COMPLETED",
            "REJECTED",
        ]:
            if not updated_task.completed_by:
                WorkflowService.finalize_task_completion(task=updated_task, completed_by=user)
            WorkflowService.handle_task_update(updated_task, old_status)

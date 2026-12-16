"""Lista las OT con datos inconsistentes. Solo lee: las correcciones se acuerdan aparte."""

from django.contrib.contenttypes.models import ContentType
from django.core.management.base import BaseCommand

from production.models import WorkOrder, WorkOrderMaterial
from production.services import WorkOrderService
from workflow.models import Task, TaskEvent
from workflow.services import WorkflowService


class Command(BaseCommand):
    help = "Revisa (sin modificar) aprobaciones, unidades y materiales de las OT."

    def handle(self, *args, **options):
        findings = [
            *self._approvals(),
            *self._converted_units(),
            *self._invalid_materials(),
        ]
        for label, order, detail in findings:
            self.stdout.write(f"{label}: OT-{order.number} ({detail})")
        self.stdout.write(f"{len(findings)} hallazgos.")

    def _approvals(self):
        sequence = WorkOrderService.STAGE_SEQUENCE
        stage_of = {WorkflowService.stage_task_type(stage): stage for stage in sequence}
        orders = {
            order.pk: order
            for order in WorkOrder.objects.exclude(status=WorkOrder.Status.CANCELLED)
        }
        tasks = Task.objects.filter(
            content_type=ContentType.objects.get_for_model(WorkOrder),
            category=Task.Category.APPROVAL,
            task_type__in=stage_of,
        ).prefetch_related("events")
        for task in tasks:
            order = orders.get(task.object_id)
            if order is None or order.current_stage not in sequence:
                continue
            stage = stage_of[task.task_type]
            current = sequence.index(order.current_stage)
            if task.status == Task.Status.CANCELLED:
                if sequence.index(stage) < current:
                    yield "avanzó sin aprobación", order, stage
                elif stage == order.current_stage:
                    yield "detenida, reiniciar aprobación", order, stage
            elif task.status == Task.Status.PENDING and stage == order.current_stage:
                decisions = [
                    event.action
                    for event in sorted(task.events.all(), key=lambda e: e.pk)
                    if event.action in (TaskEvent.Action.COMPLETED, TaskEvent.Action.REOPENED)
                ]
                if decisions and decisions[-1] == TaskEvent.Action.COMPLETED:
                    yield "pendiente con una aprobación ya registrada", order, stage

    def _converted_units(self):
        """OT manuales terminadas en una unidad distinta a la base: su ingreso no se convirtió."""
        finished = WorkOrder.objects.filter(
            status=WorkOrder.Status.FINISHED, sale_line__isnull=True
        ).select_related("product__uom")
        for order in finished:
            uom_id = (order.stage_data or {}).get("uom_id")
            if order.product and uom_id and str(uom_id) != str(order.product.uom_id):
                yield "terminada en otra unidad", order, f"revisar stock de {order.product.name}"

    def _invalid_materials(self):
        for material in WorkOrderMaterial.objects.filter(quantity_planned__lte=0).select_related(
            "work_order", "component"
        ):
            yield (
                "material sin cantidad válida",
                material.work_order,
                f"{material.component.name}: {material.quantity_planned}",
            )

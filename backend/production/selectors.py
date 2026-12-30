import logging

from django.core.exceptions import ValidationError as DjangoValidationError

logger = logging.getLogger(__name__)


class ProductionSelectorExt:
    @staticmethod
    def get_bom_queryset(request):
        from django.db.models import Prefetch, Q

        from .models import BillOfMaterials

        qs = BillOfMaterials.objects.all()
        pid = request.query_params.get("product_id")
        parent = request.query_params.get("parent_id")
        if pid:
            qs = qs.filter(product_id=pid)
        elif parent:
            qs = qs.filter(Q(product_id=parent) | Q(product__parent_template_id=parent))
        components = "lines__component"
        substitutes = "lines__substitutes__component"
        if request.method == "GET":
            from inventory.selectors import products_with_stock

            components = Prefetch("lines__component", queryset=products_with_stock())
            substitutes = Prefetch("lines__substitutes__component", queryset=products_with_stock())
        return qs.select_related(
            "product", "product__parent_template", "product__category", "yield_uom"
        ).prefetch_related(
            "lines",
            components,
            "lines__component__uom",
            "lines__uom",
            "lines__supplier",
            substitutes,
        )

    @staticmethod
    def get_stock_available(obj, context):
        from django.db.models import Sum

        c = obj.component
        if c.product_type == "SERVICE":
            return 999999
        if c.strategy.can_have_bom and c.allows_immediate_delivery:
            products_by_id = context.get("products_by_id") or {}
            prefetched = products_by_id.get(c.id)
            source = prefetched if prefetched is not None else c
            # Manufacturable quantity is in the component's base UoM: convert like stock below.
            return ProductionSelectorExt._in_material_uom(
                source.get_manufacturable_quantity() or 0.0, obj
            )
        w = obj.work_order.warehouse
        if not w:
            return 0.0

        sbp = context.get("stocks_by_product")
        req = context.get("request")

        if sbp is not None:
            stock = sbp.get(c.id, 0.0)
        else:
            if req:
                if not hasattr(req, "_stock_cache"):
                    req._stock_cache = {}
                key = (w.id, c.id)
                if key in req._stock_cache:
                    stock = req._stock_cache[key]
                else:
                    stock = req._stock_cache[key] = (
                        c.stocks.filter(warehouse=w).aggregate(t=Sum("quantity"))["t"] or 0.0
                    )
            else:
                stock = c.stocks.filter(warehouse=w).aggregate(t=Sum("quantity"))["t"] or 0.0

        return ProductionSelectorExt._in_material_uom(stock, obj)

    @staticmethod
    def _in_material_uom(quantity, obj):
        """Express a quantity in the component's base UoM in the UoM the material was planned in."""
        from decimal import Decimal

        from inventory.services import UoMService

        c = obj.component
        try:
            if c.uom and obj.uom and c.uom != obj.uom:
                quantity = UoMService.convert_quantity(Decimal(str(quantity)), c.uom, obj.uom)
        except (DjangoValidationError, ArithmeticError):
            logger.warning("Unidades sin convertir: %s -> %s", c.uom, obj.uom, exc_info=True)
        return float(quantity)

    @staticmethod
    def get_total_cost(obj):
        from decimal import Decimal

        from inventory.services import UoMService

        total = Decimal("0.00")
        for line in obj.lines.all():
            qty = line.quantity
            if line.is_outsourced:
                total += qty * line.unit_price
            else:
                if line.uom and line.component.uom and line.uom != line.component.uom:
                    try:
                        qty = UoMService.convert_quantity(
                            line.quantity, line.uom, line.component.uom
                        )
                    except (DjangoValidationError, ArithmeticError):
                        logger.warning(
                            "Unidades sin convertir: %s -> %s",
                            line.uom,
                            line.component.uom,
                            exc_info=True,
                        )
                total += qty * line.component.cost_price
        if obj.yield_quantity and obj.yield_quantity > 0:
            total = total / obj.yield_quantity
        return float(total)


def work_order_customer_name():
    """Customer a work order shows (same precedence as `sale_customer_name`): the manufacturing
    dialog override in `stage_data`, the sale order's customer, the related contact, else internal."""
    from django.db.models import CharField, F, Value
    from django.db.models.fields.json import KeyTextTransform
    from django.db.models.functions import Cast, Coalesce, NullIf

    return Coalesce(
        NullIf(Cast(KeyTextTransform("contact_name", "stage_data"), CharField()), Value("")),
        F("sale_order__customer__name"),
        F("related_contact__name"),
        Value("Manual / Interno"),
        output_field=CharField(),
    )


def work_orders_for_list(queryset):
    """Preloads what `WorkOrderListSerializer` reads."""
    return queryset.select_related(
        "sale_order__customer",
        "sale_line__product",
        "sale_line__uom",
        "product",
        "related_contact",
    ).prefetch_related("materials", "consumptions")


def open_work_orders():
    """Work orders being worked on: the only ones that can be late or due today."""
    from .models import WorkOrder

    return WorkOrder.objects.filter(status=WorkOrder.Status.IN_PROGRESS)


def work_orders_assigned_to(queryset, user):
    """Work orders with a pending task for the user or one of their groups."""
    from django.contrib.contenttypes.models import ContentType
    from django.db.models import Q

    from workflow.models import Task

    tasks = Task.objects.filter(
        content_type=ContentType.objects.get_for_model(queryset.model),
        status__in=[Task.Status.PENDING, Task.Status.IN_PROGRESS],
    )
    q = Q(assigned_to=user)
    if user.groups.exists():
        q |= Q(assigned_group__in=user.groups.all())
    return queryset.filter(id__in=tasks.filter(q).values_list("object_id", flat=True))


def work_orders_today(user, today):
    """Counters of the «Hoy» screen (ADR-0246): late, due today, mine and the queue by stage."""
    from django.db.models import Count

    qs = open_work_orders()
    by_stage = qs.values("current_stage").annotate(n=Count("id")).order_by()
    return {
        "date": today.isoformat(),
        "overdue": qs.filter(estimated_completion_date__lt=today).count(),
        "due_today": qs.filter(estimated_completion_date=today).count(),
        "mine": work_orders_assigned_to(qs, user).count(),
        "by_stage": {row["current_stage"]: row["n"] for row in by_stage},
    }

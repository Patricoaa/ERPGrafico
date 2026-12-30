from decimal import Decimal

from django.db.models import (
    BooleanField,
    Case,
    Count,
    DecimalField,
    Exists,
    ExpressionWrapper,
    F,
    IntegerField,
    OuterRef,
    Prefetch,
    Q,
    QuerySet,
    Subquery,
    Sum,
    Value,
    When,
)
from django.db.models.functions import Coalesce

from inventory.product_traits import is_service, q_tracks_stock

from .models import PricingRule, Product, ProductFavorite, Stock
from .pricing_inputs import annotate_list_price, pricing_read_prefetches


def _current_stock():
    """
    Total stock as a subquery. A `Sum("stocks__quantity")` next to `Count("variants")` in the same
    annotate joins both relations at once and multiplies the stock by the number of variants
    (ADR-0087 lote 2a, found when the column became sortable).
    """
    total = (
        Stock.objects.filter(product=OuterRef("pk"))
        .values("product")
        .annotate(total=Sum("quantity"))
        .values("total")[:1]
    )
    return Coalesce(
        Subquery(total, output_field=DecimalField(max_digits=12, decimal_places=4)),
        Value(0, output_field=DecimalField(max_digits=12, decimal_places=4)),
    )


def products_with_stock() -> QuerySet:
    """Products with `qty_on_hand` preloaded. A snapshot: for responses, never to validate stock."""
    return Product.objects.annotate(annotated_current_stock=_current_stock()).select_related("uom")


def products_with_availability_data() -> QuerySet:
    """
    Products preloaded for read-only serialization of `qty_on_hand` and `get_manufacturable_quantity`.

    Stock is a snapshot taken when the query runs and `boms` holds only active BOMs, so this is for
    responses, never for write flows that validate stock or read the full BOM list.
    """
    from production.models import BillOfMaterials, BillOfMaterialsLine

    components = Product.objects.annotate(annotated_current_stock=_current_stock()).select_related(
        "uom"
    )
    active_boms = (
        BillOfMaterials.objects.filter(active=True)
        .order_by("id")
        .prefetch_related(
            Prefetch(
                "lines",
                queryset=BillOfMaterialsLine.objects.select_related("uom").prefetch_related(
                    Prefetch("component", queryset=components),
                    Prefetch("substitutes__component", queryset=components),
                ),
            )
        )
    )
    return Product.objects.annotate(annotated_current_stock=_current_stock()).prefetch_related(
        Prefetch("boms", queryset=active_boms)
    )


def requested_fields(params) -> frozenset[str] | None:
    """`?fields=a,b` of a list: the fields to return, always with `id`; `None` returns them all."""
    names = {name.strip() for name in (params.get("fields") or "").split(",")} - {""}
    return frozenset(names | {"id"}) if names else None


def _annotate_purchase_defaults(queryset: QuerySet, only: frozenset[str] | None) -> QuerySet:
    """Last purchase price and preferred supplier, if the response reads them (`?fields=`)."""
    from contacts.models import Contact
    from purchasing.models import PurchaseLine

    if only is None or "last_purchase_price" in only:
        # Subquery O(1) para evitar N+1 en get_last_purchase_price
        last_purchase = (
            PurchaseLine.objects.filter(product=OuterRef("pk"))
            .order_by("-order__date", "-id")
            .values("unit_cost")[:1]
        )
        queryset = queryset.annotate(
            annotated_last_purchase_price=Subquery(
                last_purchase, output_field=DecimalField(max_digits=14, decimal_places=4)
            )
        )
    if only is None or "preferred_supplier_name" in only:
        # Por subquery: un JOIN a contacts encarece el plan del listado.
        supplier = Contact.objects.filter(pk=OuterRef("preferred_supplier_id"))
        queryset = queryset.annotate(
            annotated_preferred_supplier_name=Subquery(supplier.values("name")[:1])
        )
    return queryset


def list_products(*, user, params: dict) -> QuerySet:
    """
    Main product list queryset. Handles:
    - favorites annotation (per user)
    - active/archived filtering
    - variant vs template filtering
    - BOM prefetch for stock planning
    - popularity sort (POS)
    """
    from production.models import BillOfMaterials, BillOfMaterialsLine

    queryset = (
        # Only the FKs `ProductListSerializer` reads beyond the id: each extra join here costs
        # Postgres planning time (300 ms with all eight) on the most requested product query.
        Product.objects.select_related("category", "uom", "sale_uom")
        .prefetch_related(
            "attribute_values",
            "attribute_values__attribute",
            "barcodes",
            "allowed_sale_uoms",
            "attachments",
            Prefetch(
                "variants",
                # Stock y precio de lista por variante (subqueries): alimentan
                # `variants_qty_available` y `min_variant_price_gross` sin N+1.
                queryset=annotate_list_price(Product.objects.filter(is_active=True))
                .select_related("uom")
                .annotate(annotated_current_stock=_current_stock())
                .prefetch_related("attribute_values", "attribute_values__attribute", "barcodes"),
            ),
        )
        .annotate(
            annotated_current_stock=_current_stock(),
            variants_count=_variants_count(),
        )
    )
    queryset = annotate_list_price(queryset)

    queryset = _annotate_purchase_defaults(queryset, requested_fields(params))

    if user and user.is_authenticated:
        queryset = queryset.annotate(
            is_favorite=Exists(ProductFavorite.objects.filter(user=user, product=OuterRef("id")))
        )
    else:
        queryset = queryset.annotate(is_favorite=Value(False, output_field=BooleanField()))

    active_param = params.get("is_active")
    if active_param == "all":
        pass
    elif active_param == "false":
        queryset = queryset.filter(is_active=False)
    else:
        queryset = queryset.filter(is_active=True)

    # Variant visibility
    if "parent_template__isnull" not in params and "parent_template" not in params:
        show_technical = params.get("show_technical_variants", "false") == "true"
        if not show_technical:
            queryset = queryset.filter(parent_template__isnull=True)

    if params.get("parent_template"):
        # `own_base`: la gestión de variantes edita la BASE propia, no el precio que resulta.
        own_base = PricingRule.objects.filter(layer=PricingRule.Layer.BASE, active=True)
        queryset = queryset.prefetch_related(
            Prefetch("pricing_rules", queryset=own_base, to_attr="own_base_rules")
        )

    if params.get("exclude_variant_templates", "false") == "true":
        queryset = queryset.filter(has_variants=False)

    # BOM prefetch for stock planning UI
    bom_qs = BillOfMaterials.objects.filter(active=True).prefetch_related(
        Prefetch(
            "lines",
            queryset=BillOfMaterialsLine.objects.select_related("uom").prefetch_related(
                Prefetch(
                    "component",
                    queryset=Product.objects.filter(is_active=True)
                    .annotate(
                        annotated_current_stock=Coalesce(
                            Sum("stocks__quantity"), Value(0, output_field=DecimalField())
                        )
                    )
                    .select_related("uom"),
                ),
                # Equivalents add their stock to the line: same annotation, active or not.
                Prefetch(
                    "substitutes__component",
                    queryset=Product.objects.annotate(
                        annotated_current_stock=Coalesce(
                            Sum("stocks__quantity"), Value(0, output_field=DecimalField())
                        )
                    ).select_related("uom"),
                ),
            ),
        )
    )
    queryset = queryset.prefetch_related(Prefetch("boms", queryset=bom_qs))

    # Sorting
    if params.get("sort") == "popular":
        from sales.models import SaleLine, SaleOrder

        def confirmed_lines(owner: str):
            lines = SaleLine.objects.filter(
                **{owner: OuterRef("id")}, order__status=SaleOrder.Status.CONFIRMED
            )
            count = lines.values(owner).annotate(count=Count("id")).values("count")
            return Coalesce(Subquery(count), Value(0), output_field=IntegerField())

        # A template is never sold: its popularity is that of its variants (ADR-0241).
        queryset = queryset.annotate(
            sales_count=confirmed_lines("product") + confirmed_lines("product__parent_template")
        ).order_by("-is_favorite", "-sales_count", "name")
    else:
        queryset = queryset.order_by("-is_favorite", "-id")

    return queryset


def get_product_base_queryset(*, user) -> QuerySet:
    """
    Fully annotated queryset with no active filter.
    Used for detail/update/delete so archived products are accessible.
    """
    queryset = (
        Product.objects.select_related(
            "category",
            "uom",
            "sale_uom",
            "purchase_uom",
            "parent_template",
            "receiving_warehouse",
            "preferred_supplier",
        )
        .prefetch_related(
            "attribute_values",
            "attribute_values__attribute",
            "barcodes",
            "allowed_sale_uoms",
            "attachments",
            *pricing_read_prefetches(),
            Prefetch(
                "variants",
                # Las variantes se serializan con `ProductSerializer`: su precio de lista y su
                # bloque `pricing` salen de aquí, sin queries por variante (ADR-0118).
                queryset=annotate_list_price(Product.objects.filter(is_active=True))
                .select_related("uom", "category")
                .annotate(annotated_current_stock=_current_stock())
                .prefetch_related(
                    "attribute_values",
                    "attribute_values__attribute",
                    "barcodes",
                    *pricing_read_prefetches(),
                ),
            ),
        )
        .annotate(
            annotated_current_stock=_current_stock(),
            variants_count=_variants_count(),
        )
    )
    queryset = annotate_list_price(queryset)

    # Último precio de compra para que no haga N+1 en vistas de detalle
    from purchasing.models import PurchaseLine

    last_purchase_qs = (
        PurchaseLine.objects.filter(product=OuterRef("pk"))
        .order_by("-order__date", "-id")
        .values("unit_cost")[:1]
    )
    queryset = queryset.annotate(
        annotated_last_purchase_price=Subquery(
            last_purchase_qs,
            output_field=DecimalField(max_digits=14, decimal_places=4),
        )
    )

    if user and user.is_authenticated:
        queryset = queryset.annotate(
            is_favorite=Exists(ProductFavorite.objects.filter(user=user, product=OuterRef("id")))
        )
    else:
        queryset = queryset.annotate(is_favorite=Value(False, output_field=BooleanField()))

    return queryset


def _variants_count():
    """Variantes activas; de una plantilla en venta, solo las vendibles (`counts_for_template`)."""
    return Count(
        "variants",
        filter=Q(variants__is_active=True) & (Q(variants__can_be_sold=True) | Q(can_be_sold=False)),
        distinct=True,
    )


def active_variants(template: Product) -> QuerySet:
    """Variantes activas de una plantilla con su precio de lista anotado (`ProductSimpleSerializer`)."""
    return annotate_list_price(template.variants.filter(is_active=True))


def get_stock_report_data(warehouse_id: int | None = None) -> list[dict]:
    """
    Raw stock report: one dict per trackable product.
    Called by stock_report action; result is Redis-cached upstream.
    When warehouse_id is provided, quantities are scoped to that warehouse.
    """
    from decimal import Decimal

    from inventory.services import ProductService, UoMService

    products = Product.objects.filter(q_tracks_stock()).select_related("category", "uom")

    ProductService.bulk_annotate_reserved_qty(products)

    from .models import Stock, StockMove, UoM

    product_ids = [p.id for p in products]

    # The unit catalogue is small: read once instead of once per unit found in the report.
    active_uoms = list(UoM.objects.filter(is_active=True).order_by("-ratio"))

    def preloaded_smaller_uoms(uom: UoM) -> list[UoM]:
        return [u for u in active_uoms if u.category_id == uom.category_id and u.ratio < uom.ratio]

    stock_qs = Stock.objects.filter(product_id__in=product_ids)
    moves_qs = StockMove.objects.filter(product_id__in=product_ids)
    if warehouse_id:
        stock_qs = stock_qs.filter(warehouse_id=warehouse_id)
        moves_qs = moves_qs.filter(
            Q(source_location__warehouse_id=warehouse_id)
            | Q(destination_location__warehouse_id=warehouse_id)
        )

    stock_map = {
        row["product_id"]: row["total"]
        for row in stock_qs.values("product_id").annotate(total=Sum("quantity"))
    }
    moves_map = {
        row["product_id"]: row
        for row in moves_qs.values("product_id").annotate(
            moves_in=Sum(
                Case(
                    When(quantity__gt=0, then=F("quantity")),
                    default=Value(0),
                    output_field=DecimalField(),
                )
            ),
            moves_out=Sum(
                Case(
                    When(quantity__lt=0, then=F("quantity")),
                    default=Value(0),
                    output_field=DecimalField(),
                )
            ),
        )
    }

    report = []
    for p in products:
        stock_qty = stock_map.get(p.id, Decimal("0")) or Decimal("0")
        moves_row = moves_map.get(p.id, {})
        moves_in = moves_row.get("moves_in") or Decimal("0")
        moves_out = abs(moves_row.get("moves_out") or Decimal("0"))

        qty_reserved = float(p.annotated_qty_reserved or Decimal("0"))
        unit_cost = float(p.cost_price) if stock_qty > 0 else 0.0
        total_value = float(stock_qty * Decimal(str(unit_cost)))
        qty_available = float(stock_qty) - qty_reserved

        uom = p.uom
        preloaded_smaller = preloaded_smaller_uoms(uom) if uom else None
        uom_display_stock = (
            UoMService.format_quantity_display(
                Decimal(str(stock_qty)), uom, preloaded_smaller=preloaded_smaller
            )
            if uom
            else ""
        )
        uom_display_reserved = (
            UoMService.format_quantity_display(
                Decimal(str(qty_reserved)), uom, preloaded_smaller=preloaded_smaller
            )
            if uom
            else ""
        )
        uom_display_available = (
            UoMService.format_quantity_display(
                Decimal(str(qty_available)), uom, preloaded_smaller=preloaded_smaller
            )
            if uom
            else ""
        )

        report.append(
            {
                "id": p.id,
                "code": p.code,
                "internal_code": p.internal_code,
                "name": p.name,
                "category_id": p.category_id,
                "category_name": p.category.name,
                "product_type": p.product_type,
                "can_be_sold": p.can_be_sold,
                "can_be_purchased": p.can_be_purchased,
                "is_active": p.is_active,
                # A variant belongs to a product with variants (the list's «Variantes» filter).
                "has_variants": p.has_variants or p.parent_template_id is not None,
                "uom_id": uom.id if uom else None,
                "uom_category_id": uom.category_id if uom else None,
                "uom_name": uom.name if uom else "",
                "uom_abbreviation": (uom.abbreviation or uom.name) if uom else "",
                "uom_display_stock": uom_display_stock,
                "uom_display_reserved": uom_display_reserved,
                "uom_display_available": uom_display_available,
                "stock_qty": float(stock_qty),
                "unit_cost": unit_cost,
                "total_value": total_value,
                "moves_in": float(moves_in),
                "moves_out": float(moves_out),
                "qty_reserved": qty_reserved,
                "qty_available": qty_available,
            }
        )
    return report


class ProductAttributeValueSelector:
    @staticmethod
    def filter_suggestions(q: str) -> list[str]:
        from .models import ProductAttributeValue

        names = (
            ProductAttributeValue.objects.filter(value__icontains=q)
            .values_list("value", flat=True)
            .distinct()
            .order_by("value")[:10]
        )
        return list(names)


class ProductSelector:
    @staticmethod
    def filter_suggestions(q: str) -> list[str]:
        from .models import Product

        names = (
            Product.objects.filter(is_active=True, name__icontains=q)
            .values_list("name", flat=True)
            .distinct()
            .order_by("name")[:10]
        )
        return list(names)

    @staticmethod
    def get_capabilities(product: Product) -> dict:
        """What a product can report on (drives the tabs/KPIs of its analytics hub)."""
        from production.models import BillOfMaterialsLine, ProductionConsumption

        Type = Product.Type
        manufactures = product.product_type == Type.MANUFACTURABLE
        sells = bool(product.can_be_sold)

        if manufactures:
            if product.allows_immediate:
                segment = "MANUFACTURABLE_IMMEDIATE"
            elif product.track_inventory:
                segment = "MANUFACTURABLE_STOCKED"
            else:
                segment = "MANUFACTURABLE_ON_DEMAND"
        elif is_service(product):
            segment = product.product_type
        elif not sells:
            segment = "INPUT"
        else:
            segment = product.product_type

        # Component of an active BOM, or actually consumed in a work order (the product's
        # own or its variants'): the Production tab shows that consumption.
        product_ids = [product.id]
        if product.has_variants:
            product_ids += list(product.variants.values_list("id", flat=True))
        used_in_production = (
            BillOfMaterialsLine.objects.filter(
                component_id__in=product_ids, bom__active=True
            ).exists()
            or ProductionConsumption.objects.filter(product_id__in=product_ids).exists()
        )

        return {
            "sells": sells,
            "buys": bool(product.can_be_purchased),
            "tracks_stock": bool(product.track_inventory),
            "manufactures": manufactures,
            "immediate_delivery": bool(product.allows_immediate),
            # ADR-0215: recurrente = tiene contratos, no un tipo propio.
            "recurring": product.subscriptions.exists(),
            "used_in_production": used_in_production,
            "has_variants": bool(product.has_variants),
            "segment": str(segment),
        }

    @staticmethod
    def _flow_case():
        """(src_internal, dst_internal, flow): classification of a StockMove as IN/OUT/TRANSFER/ADJUSTMENT/OTHER."""
        from .models import ADJUSTMENT_VIRTUAL_NAMES

        src_internal = Q(source_location__location_type="INTERNAL")
        dst_internal = Q(destination_location__location_type="INTERNAL")
        adjustment = Q(source_location__name__in=ADJUSTMENT_VIRTUAL_NAMES) | Q(
            destination_location__name__in=ADJUSTMENT_VIRTUAL_NAMES
        )
        flow = Case(
            When(src_internal & dst_internal, then=Value("TRANSFER")),
            When(adjustment, then=Value("ADJUSTMENT")),
            When(dst_internal, then=Value("IN")),
            When(src_internal, then=Value("OUT")),
            default=Value("OTHER"),
        )
        return src_internal, dst_internal, flow

    @staticmethod
    def _stock_flow(product_ids: list[int]) -> tuple[dict, list[dict]]:
        """Entradas/salidas y evolución de stock, agregadas en la BD sobre todos los movimientos.

        Reproduce ``StockMove.direction`` con anotaciones: TRANSFER (ambas internas) y
        ADJUSTMENT (ubicación virtual de ajuste) no cuentan como entrada/salida; el stock
        sí varía con cualquier movimiento que cruce el borde de las ubicaciones internas.
        """
        from django.db.models.functions import TruncMonth

        from .models import StockMove

        src_internal, dst_internal, flow = ProductSelector._flow_case()
        decimal = DecimalField(max_digits=20, decimal_places=4)
        moves = StockMove.objects.filter(product_id__in=product_ids)

        totals = {"in_qty": 0.0, "in_cost": 0.0, "out_qty": 0.0, "out_cost": 0.0}
        directional = moves.annotate(flow=flow).filter(flow__in=("IN", "OUT"))
        for row in directional.values("flow").annotate(
            qty=Sum("quantity"),
            cost=Sum(ExpressionWrapper(F("quantity") * F("unit_cost"), output_field=decimal)),
        ):
            key = "in" if row["flow"] == "IN" else "out"
            totals[f"{key}_qty"] = float(row["qty"] or 0)
            totals[f"{key}_cost"] = float(row["cost"] or 0)

        monthly: dict[str, dict] = {}
        for row in (
            directional.annotate(month=TruncMonth("date"))
            .values("month", "flow")
            .annotate(qty=Sum("quantity"))
            .order_by("month")
        ):
            label = row["month"].strftime("%Y-%m")
            entry = monthly.setdefault(label, {"month": label, "in": 0.0, "out": 0.0})
            entry["in" if row["flow"] == "IN" else "out"] += float(row["qty"] or 0)

        delta = Case(
            When(dst_internal & ~src_internal, then=F("quantity")),
            When(src_internal & ~dst_internal, then=-F("quantity")),
            default=Value(0),
            output_field=decimal,
        )
        history = []
        cumulative = Decimal("0")
        for row in moves.values("date").annotate(delta=Sum(delta)).order_by("date"):
            cumulative += row["delta"] or Decimal("0")
            history.append({"date": row["date"].isoformat(), "stock": round(float(cumulative), 4)})

        return {"totals": totals, "monthly": list(monthly.values())}, history


class SubscriptionSelector:
    @staticmethod
    def list_subscriptions(*, params: dict) -> QuerySet:
        from django.utils import timezone

        from .models import Subscription

        queryset = (
            Subscription.objects.all().select_related("product", "supplier").order_by("-created_at")
        )

        status_filter = params.get("status")
        if status_filter:
            queryset = queryset.filter(status=status_filter)

        supplier_id = params.get("supplier")
        if supplier_id:
            queryset = queryset.filter(supplier_id=supplier_id)

        product_id = params.get("product")
        if product_id:
            queryset = queryset.filter(product_id=product_id)

        upcoming_days = params.get("upcoming_days")
        if upcoming_days:
            try:
                days = int(upcoming_days)
                threshold = timezone.localdate() + timezone.timedelta(days=days)
                queryset = queryset.filter(
                    status=Subscription.Status.ACTIVE, next_period_date__lte=threshold
                )
            except (ValueError, TypeError):
                pass

        from django.utils.dateparse import parse_date

        date_from = params.get("date_from")
        if date_from and (d := parse_date(date_from)):
            queryset = queryset.filter(start_date__gte=d)

        date_to = params.get("date_to")
        if date_to and (d := parse_date(date_to)):
            queryset = queryset.filter(start_date__lte=d)

        return queryset

    @staticmethod
    def get_stats():
        from datetime import timedelta

        from django.db.models import Case, Count, DecimalField, F, Sum, When
        from django.utils import timezone

        from .models import Subscription

        period = Subscription.RecurrencePeriod
        MONTHLY_FACTOR = {
            period.WEEKLY: Decimal("52") / Decimal("12"),
            period.QUARTERLY: Decimal("1") / Decimal("3"),
            period.SEMIANNUAL: Decimal("1") / Decimal("6"),
            period.ANNUAL: Decimal("1") / Decimal("12"),
        }
        threshold_30 = timezone.localdate() + timedelta(days=30)

        agg = Subscription.objects.aggregate(
            active_count=Count("pk", filter=Q(status=Subscription.Status.ACTIVE)),
            paused_count=Count("pk", filter=Q(status=Subscription.Status.PAUSED)),
            cancelled_count=Count("pk", filter=Q(status=Subscription.Status.CANCELLED)),
            # Equivalente mensual: un contrato anual pesa un doceavo, uno semanal ×52/12.
            total_monthly_cost=Sum(
                Case(
                    *[
                        When(recurrence_period=period, then=F("amount") * factor)
                        for period, factor in MONTHLY_FACTOR.items()
                    ],
                    default=F("amount"),
                    output_field=DecimalField(max_digits=14, decimal_places=2),
                ),
                filter=Q(status=Subscription.Status.ACTIVE),
            ),
            upcoming_renewals=Count(
                "pk",
                filter=Q(
                    status=Subscription.Status.ACTIVE,
                    next_period_date__lte=threshold_30,
                ),
            ),
        )

        return {
            "active_subscriptions": agg["active_count"],
            "paused_subscriptions": agg["paused_count"],
            "cancelled_subscriptions": agg["cancelled_count"],
            "total_monthly_cost": float(agg["total_monthly_cost"] or 0),
            "upcoming_renewals_30_days": agg["upcoming_renewals"],
        }

    @staticmethod
    def get_full_history(subscription):
        """OC, precios y notas del contrato: solo las OC enlazadas a él (ADR-0215)."""
        from billing.models import Invoice

        orders = list(
            subscription.purchase_orders.select_related(None)
            .prefetch_related("lines")
            .order_by("-subscription_period", "-id")
        )
        orders_data = [
            {
                "id": o.id,
                "number": o.number,
                "display_id": o.display_id,
                "date": o.date,
                "period": o.subscription_period,
                "status": o.status,
                "total": float(o.total),
                "receiving_status": o.receiving_status,
            }
            for o in orders
        ]
        price_history = [
            {
                "date": o.subscription_period,
                "unit_cost": float(line.unit_cost),
                "order_number": o.number,
            }
            for o in orders
            if o.status != "CANCELLED"
            for line in o.lines.all()
            if line.product_id == subscription.product_id
        ][:20]

        notes_qs = (
            Invoice.objects.filter(
                purchase_order__in=[o.id for o in orders],
                dte_type__in=[Invoice.DTEType.NOTA_CREDITO, Invoice.DTEType.NOTA_DEBITO],
            )
            .select_related("purchase_order")
            .order_by("-date")
        )
        notes_data = [
            {
                "id": n.id,
                "number": n.number,
                "display_id": n.display_id,
                "date": n.date,
                "status": n.status,
                "dte_type": n.dte_type,
                "total": float(n.total),
                "purchase_order_number": n.purchase_order.number if n.purchase_order else None,
            }
            for n in notes_qs
        ]

        return {
            "orders": orders_data,
            "price_history": price_history,
            "notes": notes_data,
            "product_name": subscription.product.name,
            "supplier_name": subscription.supplier.name,
        }


class StockMoveSelector:
    @staticmethod
    def stock_level(product_id: int, warehouse_id: int) -> str:
        from decimal import Decimal

        from .models import Stock

        stock = Stock.objects.filter(
            product_id=product_id,
            warehouse_id=warehouse_id,
        ).first()
        total = stock.quantity if stock else Decimal("0.0")
        return str(total)

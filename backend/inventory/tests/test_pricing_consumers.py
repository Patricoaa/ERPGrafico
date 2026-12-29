"""Consumidores de backend del precio de venta leen las reglas BASE (#276 fase 3, ADR-0163)."""

from datetime import date, datetime
from datetime import timezone as dt_timezone
from decimal import Decimal
from unittest import mock

import pytest
from django.core.exceptions import ValidationError
from rest_framework.test import APIClient

from contacts.models import Contact
from inventory.models import (
    PricingRule,
    Product,
    ProductAttribute,
    ProductAttributeValue,
    ProductCategory,
    UoM,
    UoMCategory,
    Warehouse,
)
from inventory.pricing_write import apply_product_pricing

BASE = PricingRule.Layer.BASE


@pytest.fixture
def uom(db):
    return UoM.objects.create(
        name="Unidad", category=UoMCategory.objects.create(name="Unit"), uom_type="REFERENCE"
    )


@pytest.fixture
def category(db):
    return ProductCategory.objects.create(name="Impresos")


@pytest.fixture
def make(uom, category):
    def _make(**kwargs):
        values = dict(
            name="Tarjeta",
            category=category,
            uom=uom,
            sale_uom=uom,
            purchase_uom=uom,
            product_type="STORABLE",
        )
        values.update(kwargs)
        return Product.objects.create(**values)

    return _make


def _fixed(product, gross):
    apply_product_pricing(product, {"base": {"mode": "FIXED", "gross": gross}})


def _open(product):
    apply_product_pricing(product, {"base": {"mode": "OPEN"}})


# ── Devoluciones sin línea de origen ─────────────────────────────────────────


def _order():
    from sales.models import SaleOrder

    customer = Contact.objects.create(name="Cliente", tax_id="11111111-1")
    return SaleOrder.objects.create(
        customer=customer,
        number="T-RET",
        total=Decimal("0"),
        total_net=Decimal("0"),
        total_tax=Decimal("0"),
    )


def test_return_without_origin_uses_engine_price(make):
    from sales.return_services import ReturnService

    product = make()
    _fixed(product, "1190")
    apply_product_pricing(
        product,
        {
            "adjustments": [
                {
                    "name": "Promo",
                    "operator": "GE",
                    "min_quantity": "1",
                    "rule_type": "FIXED",
                    "fixed_price_gross": "952",
                    "priority": 5,
                },
            ]
        },
    )
    wh = Warehouse.objects.create(name="Bodega", code="B1")
    ret = ReturnService.create_return_from_note_request(
        _order(), [{"product_id": product.id, "quantity": 1}], wh.id
    )
    line = ret.lines.get()
    assert line.unit_price_gross == Decimal("952")
    assert line.unit_price == Decimal("800")


def test_return_without_origin_open_requires_price(make):
    from sales.return_services import ReturnService

    product = make()
    _open(product)
    wh = Warehouse.objects.create(name="Bodega", code="B1")
    with pytest.raises(ValidationError) as exc:
        ReturnService.create_return_from_note_request(
            _order(), [{"product_id": product.id, "quantity": 1}], wh.id
        )
    assert "items.0.unit_price_gross" in exc.value.message_dict


def test_return_without_origin_open_uses_payload_gross(make):
    from sales.return_services import ReturnService

    product = make()
    _open(product)
    wh = Warehouse.objects.create(name="Bodega", code="B1")
    ret = ReturnService.create_return_from_note_request(
        _order(), [{"product_id": product.id, "quantity": 1, "unit_price_gross": "1190"}], wh.id
    )
    line = ret.lines.get()
    assert (line.unit_price_gross, line.unit_price) == (Decimal("1190"), Decimal("1000"))


# ── Margen ───────────────────────────────────────────────────────────────────


def test_margin_task_enqueued_on_base_change(make, django_capture_on_commit_callbacks):
    template = make(has_variants=True)
    _fixed(template, "1190")
    inherit = make(parent_template=template)
    own = make(parent_template=template)
    _fixed(own, "2380")
    with mock.patch("inventory.tasks.check_product_margin_task.delay") as delay:
        with django_capture_on_commit_callbacks(execute=True):
            _fixed(template, "1428")
    queued = {call.args[0] for call in delay.call_args_list}
    assert template.id in queued and inherit.id in queued
    assert own.id not in queued


def test_margin_task_not_enqueued_on_adjustment_change(make, django_capture_on_commit_callbacks):
    product = make()
    _fixed(product, "1190")
    with mock.patch("inventory.tasks.check_product_margin_task.delay") as delay:
        with django_capture_on_commit_callbacks(execute=True):
            apply_product_pricing(
                product,
                {
                    "adjustments": [
                        {
                            "name": "Promo",
                            "operator": "GE",
                            "min_quantity": "1",
                            "rule_type": "FIXED",
                            "fixed_price_gross": "952",
                        },
                    ]
                },
            )
    assert delay.call_count == 0


def _run_margin(product):
    from inventory.tasks import check_product_margin_task
    from workflow.models import WorkflowSettings

    settings = WorkflowSettings.get_settings()
    settings.low_margin_threshold_percent = 50
    settings.save()
    Product.objects.filter(pk=product.pk).update(cost_price=Decimal("800"))
    with mock.patch("inventory.tasks.WorkflowService.send_notification") as notify:
        check_product_margin_task(product.id)
    return notify


def test_margin_task_uses_base_price(make):
    product = make()
    _fixed(product, "1190")  # neto 1000, costo 800 → 20 % < 50 %
    notify = _run_margin(product)
    assert notify.call_count == 1
    assert "1,000" in notify.call_args.kwargs["message"]


def test_margin_task_skips_open_base(make):
    product = make()
    _open(product)
    assert _run_margin(product).call_count == 0


# ── Historial de precio de lista ─────────────────────────────────────────────


def _at(day: date) -> datetime:
    return datetime(day.year, day.month, day.day, 12, tzinfo=dt_timezone.utc)


def _date_last_base_history(product, day):
    rule = PricingRule.objects.get(product=product, layer=BASE, active=True)
    last = rule.history.latest("history_id")
    rule.history.filter(pk=last.pk).update(history_date=_at(day))


def test_list_price_changes_reads_base_history(make):
    from inventory.pricing_selector import _list_price_changes

    product = make()
    _fixed(product, "1190")
    _date_last_base_history(product, date(2025, 12, 1))
    _fixed(product, "1428")
    _date_last_base_history(product, date(2026, 3, 1))
    _fixed(product, "1785")
    _date_last_base_history(product, date(2026, 6, 1))
    product.cost_price = Decimal("1")  # una edición del producto no cambia el precio de lista
    product.save()

    result = _list_price_changes(product, None, date(2026, 12, 31))
    assert result["baseline"] == pytest.approx(1000.0)
    assert result["baseline_gross"] == pytest.approx(1190.0)
    assert [
        (c["date"], c["from"], c["to"], c["from_gross"], c["to_gross"]) for c in result["changes"]
    ] == [
        ("2026-03-01", 1000.0, 1200.0, 1190.0, 1428.0),
        ("2026-06-01", 1200.0, 1500.0, 1428.0, 1785.0),
    ]


def test_list_price_changes_inherit_reads_template_history(make):
    from inventory.pricing_selector import _list_price_changes

    template = make(has_variants=True)
    _fixed(template, "1190")
    _date_last_base_history(template, date(2025, 12, 1))
    _fixed(template, "1428")
    _date_last_base_history(template, date(2026, 3, 1))
    variant = make(parent_template=template)
    result = _list_price_changes(variant, None, date(2026, 12, 31))
    assert result["baseline"] == pytest.approx(1000.0)
    assert [c["to"] for c in result["changes"]] == [1200.0]


def test_pricing_today_uses_list_price(make):
    from inventory.pricing_selector import PricingParams, PricingSelector

    product = make()
    _fixed(product, "1190")
    Product.objects.filter(pk=product.pk).update(cost_price=Decimal("400"))
    product.refresh_from_db()
    today = PricingSelector.get_pricing(product, PricingParams())["today"]
    assert today["list_price_gross"] == pytest.approx(1190.0)
    assert today["list_price_net"] == pytest.approx(1000.0)
    assert today["list_margin_pct"] == pytest.approx(60.0)


def test_pricing_today_open_has_no_list_price(make):
    from inventory.pricing_selector import PricingParams, PricingSelector

    product = make()
    _open(product)
    today = PricingSelector.get_pricing(product, PricingParams())["today"]
    assert today["list_price_gross"] is None
    assert today["list_price_net"] is None
    assert today["list_margin_pct"] is None


# ── Impacto de ventas ────────────────────────────────────────────────────────


def test_rule_windows_excludes_base(make):
    from inventory.sales_impact_selector import rule_windows

    product = make()
    _fixed(product, "1190")
    apply_product_pricing(
        product,
        {
            "adjustments": [
                {
                    "name": "Mayorista",
                    "operator": "GE",
                    "min_quantity": "10",
                    "rule_type": "FIXED",
                    "fixed_price_gross": "952",
                },
            ]
        },
    )
    assert [w["name"] for w in rule_windows(product, [product.id])] == ["Mayorista"]


def test_segment_base_counts_as_list(make):
    from inventory.sales_impact_selector import SalesImpactParams, SalesImpactSelector
    from inventory.tests.test_sales_impact_selector import _sale

    product = make()
    env = {
        "uom": product.uom,
        "product": product,
        "customer": Contact.objects.create(name="Cliente", tax_id="11111111-1"),
        "warehouse": Warehouse.objects.create(name="Bodega", code="B1"),
    }
    _sale(env, source="BASE", list_gross="1190")
    _sale(env, source="OPEN")
    result = SalesImpactSelector.get_sales_impact(
        product, SalesImpactParams(date_from=date(2026, 1, 1), date_to=date(2026, 12, 31))
    )
    assert {s["key"] for s in result["segments"]} == {"list", "manual"}


# ── Analítica, abastecimiento y variantes ────────────────────────────────────


def test_sale_histogram_uses_list_price(make):
    from inventory.product_analytics import ProductAnalyticsService

    product = make()
    _fixed(product, "15000")
    _open(make(name="Abierto"))
    dist = {r["id"]: r["value"] for r in ProductAnalyticsService.get_price_range_distribution()}
    assert dist["10.000 – 50.000"] == 1
    assert sum(dist.values()) == 1  # el abierto no tiene precio de lista


def test_sourcing_selector_price_from_base(make, uom):
    from inventory.costs_selector import _to_base_factory
    from inventory.sourcing_selector import SourcingSelector
    from production.models import BillOfMaterials, BillOfMaterialsLine

    component = make(name="Papel")
    Product.objects.filter(pk=component.pk).update(cost_price=Decimal("100"))
    parent = make(name="Libreta", product_type="MANUFACTURABLE")
    _fixed(parent, "1190")
    bom = BillOfMaterials.objects.create(product=parent, name="BOM", active=True)
    BillOfMaterialsLine.objects.create(bom=bom, component=component, quantity=Decimal("2"), uom=uom)
    (row,) = SourcingSelector._used_in([component.id], 10, _to_base_factory())["parents"]
    assert row["price_net"] == pytest.approx(1000.0)
    assert row["margin_pct"] == pytest.approx(80.0)


def test_generate_variants_creates_no_base(make):
    from inventory.services import PricingService, ProductService

    template = make(has_variants=True)
    _fixed(template, "1190")
    color = ProductAttribute.objects.create(name="Color")
    values = [
        ProductAttributeValue.objects.create(attribute=color, value=f"C{i}") for i in range(2)
    ]
    ProductService.generate_variants(
        template, [{"attribute": color.pk, "values": [v.pk for v in values]}]
    )
    variants = list(Product.objects.filter(parent_template=template))
    assert len(variants) == 2
    assert not PricingRule.objects.filter(product__in=variants).exists()
    for variant in variants:
        assert PricingService.resolve_product_price(variant, Decimal("1")).price_gross == Decimal(
            "1190"
        )


# ── Endpoints retirados ──────────────────────────────────────────────────────


def test_removed_endpoints_404(make):
    from django.contrib.auth import get_user_model

    client = APIClient()
    client.force_authenticate(
        user=get_user_model().objects.create_superuser(username="u", password="x")
    )
    template = make(has_variants=True)
    assert (
        client.post(f"/api/inventory/products/{template.id}/sync-variant-prices/").status_code
        == 404
    )
    assert (
        client.post(
            f"/api/inventory/products/{template.id}/bulk-set-surcharge/",
            {"surcharge": 100},
            format="json",
        ).status_code
        == 404
    )
    assert client.get("/api/inventory/uom-prices/").status_code == 404


# ── Datos demo ───────────────────────────────────────────────────────────────


@pytest.mark.django_db(transaction=False)
def test_setup_demo_data_creates_bases(db, settings):
    settings.DEBUG = True  # el comando solo corre en desarrollo
    from django.core.management import call_command

    call_command("setup_demo_data")
    bases = PricingRule.objects.filter(layer=BASE, active=True)
    assert bases.get(product__code="SRV-VTA-DIN").base_mode == PricingRule.BaseMode.OPEN
    assert bases.get(product__code="PT-TAR-STAN").base_mode == PricingRule.BaseMode.OPEN
    assert bases.get(product__code="SRV-DIS-GRA").fixed_price_gross == Decimal("29750")
    # Variante con el mismo precio que la plantilla: hereda; la de precio propio tiene BASE.
    assert not bases.filter(product__code="PT-POL-BLA-L").exists()
    assert bases.get(product__code="PT-POL-NEG-XL").base_mode == PricingRule.BaseMode.FIXED
    sellable = Product.objects.filter(can_be_sold=True, parent_template__isnull=True)
    assert not sellable.exclude(pk__in=bases.values("product_id")).exists()

    # ADR-0238: las variantes demo salen del mismo servicio que las de la app.
    from inventory.variant_sharing import VARIANT_SHARED_FIELDS

    variants = Product.objects.filter(parent_template__isnull=False)
    assert variants.count() == 10
    assert variants.values("name").distinct().count() == 10
    for variant in variants.select_related("parent_template"):
        for field in VARIANT_SHARED_FIELDS:
            assert getattr(variant, field) == getattr(variant.parent_template, field), field
    assert variants.get(code="PT-POL-BLA-L").name == "Polera Corporativa (Blanco, L)"
    assert variants.get(code="PT-IMP-COL-BON-CAR").name == "Impresión a color (Bond 75g, Carta)"
    custom = variants.get(variant_display_name__isnull=False)
    assert (custom.code, custom.name) == ("PT-POL-NEG-XL", "Polera Corporativa Negra XL")

    # #402 (ADR-0204): impresiones con variantes y fotocopia, de entrega inmediata y sin stock.
    from production.models import BillOfMaterials

    for template_code in ("PT-IMP-COL", "PT-IMP-BN"):
        template = Product.objects.get(code=template_code)
        variants = list(template.variants.all())
        assert template.has_variants and len(variants) == 4
        assert {
            tuple(sorted(v.attribute_values.values_list("value", flat=True))) for v in variants
        } == {
            ("Bond 75g", "Carta"),
            ("Bond 75g", "Oficio"),
            ("Carta", "Couché 150g"),
            ("Couché 150g", "Oficio"),
        }
        for v in variants:
            assert v.allows_immediate and not v.track_inventory
            assert BillOfMaterials.objects.filter(product=v, active=True).exists()
    photocopy = Product.objects.get(code="PT-FOT-BN")
    assert photocopy.product_type == Product.Type.MANUFACTURABLE and photocopy.allows_immediate
    assert not photocopy.track_inventory and photocopy.has_active_bom()
    assert not Product.objects.filter(
        name__icontains="Fotocopiado", product_type=Product.Type.SERVICE
    ).exists()
    # Ningún producto de entrega inmediata trae etapas por defecto: sus ventas no irían al taller.
    assert not Product.objects.filter(
        allows_immediate_delivery=True, mfg_enable_press=True
    ).exists()

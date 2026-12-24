"""Convertir un producto existente en uno con variantes (ADR-0241, #851)."""

from decimal import Decimal
from uuid import uuid4

import pytest
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.utils import timezone
from rest_framework.test import APIClient

from contacts.models import Contact
from inventory.models import (
    InventoryCount,
    InventoryCountLine,
    Location,
    PricingRule,
    Product,
    ProductAttribute,
    ProductAttributeValue,
    ProductBarcode,
    ProductCategory,
    ProductFavorite,
    Stock,
    StockMove,
    UoM,
    UoMCategory,
    Warehouse,
)
from inventory.services import PricingService
from inventory.testing import set_base_price
from production.models import BillOfMaterials, BillOfMaterialsLine
from production.services import WorkOrderService
from purchasing.models import PurchaseLine, PurchaseOrder
from purchasing.serializers import PurchaseLineSerializer
from sales.models import SaleLine, SaleOrder

pytestmark = pytest.mark.django_db


@pytest.fixture
def env():
    units = UoMCategory.objects.create(name="Unidad")
    unit = UoM.objects.create(name="Unidad", ratio=1, category=units)
    hundred = UoM.objects.create(name="Ciento", ratio=100, category=units)
    category = ProductCategory.objects.create(name="Impresos", prefix="IMP")
    warehouse = Warehouse.objects.create(name="Bodega", code="B1")
    shelf = Location.objects.create(name="P", location_type="INTERNAL", warehouse=warehouse)
    supplier = Location.objects.create(name="Prod", location_type="PRODUCTION", warehouse=warehouse)
    product = Product.objects.create(
        name="Tarjeta",
        code="TAR-1",
        category=category,
        uom=unit,
        sale_uom=unit,
        receiving_warehouse=warehouse,
        cost_price=300,
    )
    product.allowed_sale_uoms.set([hundred])
    ProductBarcode.objects.create(product=product, code="780001")
    set_base_price(product, 1190)
    paper = ProductAttribute.objects.create(name="Papel")
    size = ProductAttribute.objects.create(name="Tamaño")
    values = {
        name: ProductAttributeValue.objects.create(attribute=attribute, value=name)
        for attribute, names in ((paper, ("Couché", "Bond")), (size, ("A4", "A5")))
        for name in names
    }
    admin = get_user_model().objects.create_superuser(username="admin", password="x")
    client = APIClient()
    client.force_authenticate(admin)
    return {
        "product": product,
        "values": values,
        "client": client,
        "admin": admin,
        "unit": unit,
        "hundred": hundred,
        "category": category,
        "warehouse": warehouse,
        "shelf": shelf,
        "supplier": supplier,
    }


def _row(env, *names, **extra):
    return {"values": [env["values"][name].pk for name in names], **extra}


def _convert(env, *rows, status=201, client=None, key=None, **extra):
    response = (client or env["client"]).post(
        f"/api/inventory/products/{env['product'].pk}/convert-to-variants/",
        {"variants": list(rows), **extra},
        format="json",
        HTTP_IDEMPOTENCY_KEY=key or str(uuid4()),
    )
    assert response.status_code == status, response.content
    return response.json()


def _rule(env, **fields):
    return PricingRule.objects.create(
        **{"name": "Regla", "uom": env["unit"], "min_quantity": 10, "product": env["product"]}
        | fields
    )


def test_the_product_becomes_the_first_variant_and_keeps_its_record(env):
    product = env["product"]
    Stock.objects.create(product=product, warehouse=env["warehouse"], quantity=7)
    code = product.internal_code

    result = _convert(env, _row(env, "Couché"), _row(env, "Bond", name="Económica"))

    assert result["variant"] == product.pk and len(result["created"]) == 1
    template = Product.objects.get(pk=result["template"])
    product.refresh_from_db()
    assert product.parent_template == template and not product.has_variants
    assert (product.name, product.code, product.internal_code) == (
        "Tarjeta (Couché)",
        "TAR-1",
        code,
    )
    assert (product.cost_price, product.qty_on_hand) == (300, 7)
    assert list(product.barcodes.values_list("code", flat=True)) == ["780001"]
    assert (template.name, template.code, template.has_variants) == ("Tarjeta", None, True)
    assert (template.cost_price, template.qty_on_hand) == (0, 0)
    assert template.receiving_warehouse == env["warehouse"]
    created = Product.objects.get(pk=result["created"][0])
    assert (created.name, created.cost_price) == ("Económica", 0)
    for one in (template, created):
        assert list(one.allowed_sale_uoms.all()) == [env["hundred"]]
        assert one.uom == env["unit"] and one.category == env["category"]


def test_names_can_be_chosen(env):
    result = _convert(env, _row(env, "Couché", name="Tarjeta clásica"), template_name=" Tarjetas ")
    assert Product.objects.get(pk=result["template"]).name == "Tarjetas"
    env["product"].refresh_from_db()
    assert env["product"].name == "Tarjeta clásica"


def test_the_price_does_not_change_at_any_quantity(env):
    product = env["product"]
    _rule(env, rule_type="DISCOUNT_PERCENTAGE", discount_percentage="10", min_quantity=10)
    _rule(env, fixed_price_gross=800, min_quantity=50)
    _rule(
        env, rule_type="PACKAGE_FIXED", fixed_price_gross=65000, uom=env["hundred"], min_quantity=1
    )
    _rule(env, fixed_price_gross=1, min_quantity=1, active=False)
    # Una regla de la categoría tiene menos alcance que las del producto, antes y después.
    _rule(env, product=None, category=env["category"], fixed_price_gross=700, min_quantity=5)
    cases = [(q, env["unit"].pk) for q in (1, 5, 10, 49, 50, 500)] + [(1, env["hundred"].pk)]

    def prices(item):
        return [
            PricingService.get_effective_sale_price(item.pk, q, uom)["price_gross"]
            for q, uom in cases
        ]

    before = prices(product)
    assert len(set(before)) > 3
    result = _convert(env, _row(env, "Couché"), _row(env, "Bond"))

    assert prices(product) == before
    assert prices(Product.objects.get(pk=result["created"][0])) == before
    assert not product.pricing_rules.filter(active=True).exists()
    template_rules = PricingRule.objects.filter(product=result["template"])
    assert template_rules.count() == template_rules.filter(active=True).count() == 4


def test_an_open_price_stays_open(env):
    set_base_price(env["product"], mode="OPEN")
    result = _convert(env, _row(env, "Couché"))
    base = PricingRule.objects.get(product=result["template"], active=True)
    assert base.base_mode == "OPEN"


def test_open_documents_keep_working_with_the_variant(env):
    product, unit = env["product"], env["unit"]
    contact = Contact.objects.create(name="Contacto", tax_id="11111111-1")
    order = SaleOrder.objects.create(customer=contact, status=SaleOrder.Status.CONFIRMED)
    sale = SaleLine.objects.create(
        order=order, product=product, quantity=1, unit_price=1000, uom=unit
    )
    purchase = PurchaseLine.objects.create(
        order=PurchaseOrder.objects.create(supplier=contact, warehouse=env["warehouse"]),
        product=product,
        quantity=1,
        unit_cost=300,
        uom=unit,
    )
    count_line = InventoryCountLine.objects.create(
        count=InventoryCount.objects.create(warehouse=env["warehouse"], created_by=env["admin"]),
        product=product,
        theoretical_qty=0,
    )
    book = Product.objects.create(
        name="Libro", category=env["category"], uom=unit, product_type="MANUFACTURABLE"
    )
    bom = BillOfMaterials.objects.create(product=book, name="LdM")
    BillOfMaterialsLine.objects.create(bom=bom, component=product, quantity=2, uom=unit)
    work_order = WorkOrderService.create_manual(
        book, 1, "Libro", uom=unit, warehouse=env["warehouse"]
    )
    material = WorkOrderService.add_material(work_order, product, Decimal("2"))
    move = StockMove.objects.create(
        product=product,
        source_location=env["supplier"],
        destination_location=env["shelf"],
        quantity=5,
        unit_cost=300,
        date=timezone.localdate(),
        description="Entrada",
    )

    _convert(env, _row(env, "Couché"), _row(env, "Bond"))

    for record in (sale, purchase, count_line, move):
        record.refresh_from_db()
        assert record.product_id == product.pk
    material.refresh_from_db()
    assert material.component_id == product.pk
    assert bom.lines.get().component_id == product.pk
    # Lo ya escrito en la venta no cambia de nombre.
    assert sale.description == "Tarjeta"
    # Un borrador del POS guarda el id: el producto se sigue pudiendo vender.
    cart = env["client"].post(
        "/api/inventory/products/validate-cart/",
        {"items": [{"product_id": product.pk, "quantity": 1, "uom_id": unit.pk}]},
        format="json",
    )
    assert cart.json()["unsellable"] == []
    # Y se puede volver a guardar la compra pendiente.
    line = PurchaseLineSerializer(
        data={"product": product.pk, "quantity": 2, "uom": unit.pk, "unit_cost": 300}
    )
    assert line.is_valid(), line.errors


def test_its_bom_stays_with_it(env):
    product = env["product"]
    Product.objects.filter(pk=product.pk).update(product_type="MANUFACTURABLE")
    bom = BillOfMaterials.objects.create(product=product, name="LdM")
    result = _convert(env, _row(env, "Couché"), _row(env, "Bond"))
    bom.refresh_from_db()
    product.refresh_from_db()
    assert bom.product_id == product.pk and bom.active and product.has_bom
    assert not BillOfMaterials.objects.filter(product__in=result["created"]).exists()


def test_the_template_takes_the_favorites_and_the_popularity(env):
    product = env["product"]
    other = Product.objects.create(name="Afiche", category=env["category"], uom=env["unit"])
    ProductFavorite.objects.create(user=env["admin"], product=product)
    contact = Contact.objects.create(name="Contacto", tax_id="11111111-1")
    order = SaleOrder.objects.create(customer=contact, status=SaleOrder.Status.CONFIRMED)

    def sell(item, times):
        for _ in range(times):
            SaleLine.objects.create(
                order=order, product=item, quantity=1, unit_price=1000, uom=env["unit"]
            )

    sell(product, 2)
    sell(other, 3)
    result = _convert(env, _row(env, "Couché"), _row(env, "Bond"))
    sell(Product.objects.get(pk=result["created"][0]), 2)

    favorite = ProductFavorite.objects.get(user=env["admin"])
    assert favorite.product_id == result["template"]
    favorite.delete()  # sin favoritos manda la popularidad: 2 + 2 ventas contra 3
    rows = env["client"].get("/api/inventory/products/?sort=popular").json()["results"]
    assert [row["id"] for row in rows] == [result["template"], other.pk]


def test_a_mistake_changes_nothing(env):
    product = env["product"]
    repeated = _convert(env, _row(env, "Couché"), _row(env, "Couché"), status=400)
    assert "variants.1.values" in str(repeated)
    assert "variants.0.values" in str(_convert(env, {"name": "Sin atributos"}, status=400))
    mixed = _convert(env, _row(env, "Couché"), _row(env, "Bond", "A4"), status=400)
    assert "variants.1.values" in str(mixed)
    assert "template_name" in str(
        _convert(env, _row(env, "Couché"), template_name="x" * 256, status=400)
    )
    _convert(env, status=400)
    _convert(env, _row(env, "Couché", id=product.pk), status=400)

    product.refresh_from_db()
    assert Product.objects.count() == 1
    assert product.parent_template_id is None and product.name == "Tarjeta"
    assert product.pricing_rules.get(active=True).fixed_price_gross == 1190


def test_only_an_active_product_without_variants_is_converted_once(env):
    key = str(uuid4())
    first = _convert(env, _row(env, "Couché"), key=key)
    assert _convert(env, _row(env, "Couché"), key=key) == first  # reintento de la misma petición
    assert "ya es una variante" in str(_convert(env, _row(env, "Couché"), status=400))
    env["product"] = Product.objects.get(pk=first["template"])
    assert "ya usa variantes" in str(_convert(env, _row(env, "Couché"), status=400))
    env["product"] = Product.objects.create(
        name="Vieja", category=env["category"], uom=env["unit"], is_active=False
    )
    assert "Restaure" in str(_convert(env, _row(env, "Couché"), status=400))


def test_needs_permission_to_add_and_change_products(env):
    user = get_user_model().objects.create_user(username="limited", password="x")
    user.user_permissions.add(
        *Permission.objects.filter(
            codename__in=("add_product", "view_product"), content_type__app_label="inventory"
        )
    )
    client = APIClient()
    client.force_authenticate(user)
    _convert(env, _row(env, "Couché"), client=client, status=403)


def test_an_existing_product_is_not_turned_into_a_template_by_editing_it(env):
    url = f"/api/inventory/products/{env['product'].pk}/"
    response = env["client"].patch(url, {"has_variants": True}, format="json")
    assert response.status_code == 400 and "conviértalo" in response.content.decode()
    assert env["client"].patch(url, {"name": "Tarjetón"}, format="json").status_code == 200

"""Reglas de totales de documentos emitidos (core/document_integrity.py, #488)."""

from datetime import date
from decimal import Decimal
from io import StringIO

import pytest
from django.core.management import call_command
from django.core.management.base import CommandError

from contacts.models import Contact
from core.document_integrity import document_total_violations
from inventory.models import Product, ProductCategory, UoM, UoMCategory
from purchasing.models import PurchaseLine, PurchaseOrder
from sales.models import SaleLine, SaleOrder

pytestmark = pytest.mark.django_db
D = Decimal


@pytest.fixture
def catalog():
    uom_cat, _ = UoMCategory.objects.get_or_create(name="Unidades")
    uom, _ = UoM.objects.get_or_create(name="unidad", defaults={"ratio": 1, "category": uom_cat})
    cat, _ = ProductCategory.objects.get_or_create(name="Test", defaults={"prefix": "TST"})
    product = Product.objects.create(
        name="Diseño", internal_code="DIS-488", product_type=Product.Type.SERVICE,
        uom=uom, category=cat, cost_price=D("0"),
    )
    return {"uom": uom, "product": product, "contact": Contact.objects.create(name="Cliente", tax_id="11111111-1")}


@pytest.fixture
def sale(catalog):
    order = SaleOrder.objects.create(customer=catalog["contact"], date=date(2026, 10, 1))
    SaleLine.objects.create(order=order, product=catalog["product"], quantity=D("4"),
                            unit_price=D("2100.84"), unit_price_gross=D("2500"),
                            tax_rate=D("19"), uom=catalog["uom"])
    order.recalculate_totals()
    SaleOrder.objects.filter(pk=order.pk).update(status="CONFIRMED")
    return order


@pytest.fixture
def purchase(catalog):
    order = PurchaseOrder.objects.create(supplier=catalog["contact"], date=date(2026, 10, 1))
    PurchaseLine.objects.create(order=order, product=catalog["product"], quantity=D("2"),
                                unit_cost=D("5000"), tax_rate=D("19"), uom=catalog["uom"])
    order.recalculate_totals()
    PurchaseOrder.objects.filter(pk=order.pk).update(status="CONFIRMED")
    return order


def rules(violations):
    return sorted((v.document, v.rule) for v in violations)


def test_documents_built_by_their_services_have_no_violations(sale, purchase):
    assert document_total_violations() == []


def test_net_plus_tax_must_equal_total(sale):
    SaleOrder.objects.filter(pk=sale.pk).update(total_tax=D("0"))
    assert ("SaleOrder", "D1a") in rules(document_total_violations())


def test_sale_total_must_match_its_lines(sale):
    SaleOrder.objects.filter(pk=sale.pk).update(total=D("9999"), total_net=D("8000"), total_tax=D("1999"))
    assert rules(document_total_violations()) == [("SaleOrder", "D1b")]


def test_sale_global_discount_is_part_of_the_expected_total(sale):
    SaleOrder.objects.filter(pk=sale.pk).update(
        total_discount_amount=D("1000"), total=D("9000"), total_net=D("7563"), total_tax=D("1437"),
    )
    assert document_total_violations() == []


def test_purchase_net_must_match_its_lines(purchase):
    PurchaseOrder.objects.filter(pk=purchase.pk).update(total_net=D("1"), total_tax=D("0"), total=D("1"))
    assert rules(document_total_violations()) == [("PurchaseOrder", "D1b")]


def test_document_without_lines_must_have_zero_total(sale):
    sale.lines.all().delete()
    assert ("SaleOrder", "D1c") in rules(document_total_violations())


@pytest.mark.parametrize("status", ["DRAFT", "CANCELLED"])
def test_drafts_and_cancelled_documents_are_ignored(sale, status):
    SaleOrder.objects.filter(pk=sale.pk).update(status=status, total=D("1"))
    assert document_total_violations() == []


def test_audit_command_reports_and_fails_strict(sale):
    SaleOrder.objects.filter(pk=sale.pk).update(total=D("1"))
    out = StringIO()
    with pytest.raises(CommandError):
        call_command("audit_document_integrity", "--strict", stdout=out)
    text = out.getvalue()
    assert "DOC-D1b" in text and f"SaleOrder {sale.pk}: D1b" in text

"""Aportes y retiros de socios en bienes (issue #985, ADR-0266)."""

import uuid
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from accounting.models import Account, AccountingSettings, AccountType
from contacts.models import Contact
from contacts.partner_models import PartnerTransaction
from inventory.models import Location, Product, ProductCategory, Stock, UoM, UoMCategory, Warehouse

pytestmark = pytest.mark.django_db
Type = PartnerTransaction.Type


@pytest.fixture
def goods():
    def account(name, code, kind):
        return Account.objects.create(name=name, code=code, account_type=kind)

    settings = AccountingSettings.get_solo()
    settings.partner_capital_contribution_account = account(
        "Aportes", "3.1.985", AccountType.EQUITY
    )
    settings.partner_provisional_withdrawal_account = account(
        "Retiros", "3.2.985", AccountType.EQUITY
    )
    settings.partner_dividends_payable_account = account(
        "Dividendos", "2.1.985", AccountType.LIABILITY
    )
    settings.save()

    units = UoMCategory.objects.create(name="Hojas 985")
    sheet = UoM.objects.create(name="Hoja", category=units, ratio=1, uom_type="REFERENCE")
    ream = UoM.objects.create(name="Resma", category=units, ratio=500, uom_type="BIGGER")
    category = ProductCategory.objects.create(
        name="Papeles 985", asset_account=account("Existencias", "1.1.03.985", AccountType.ASSET)
    )
    product = Product.objects.create(
        name="Papel", category=category, uom=sheet, track_inventory=True
    )
    warehouse = Warehouse.objects.create(name="Bodega", code="B985")
    Location.objects.create(location_type="INTERNAL", warehouse=warehouse, name="Interna 985")
    partner = Contact.objects.create(name="Socia", tax_id="22222222-2", is_partner=True)

    client = APIClient()
    client.force_authenticate(user=get_user_model().objects.create_superuser("goods", password="x"))

    def post(direction, quantity, uom=sheet, contact=partner, **extra):
        return client.post(
            f"/api/contacts/{contact.pk}/partner_goods_movement/",
            {
                "direction": direction,
                "product_id": product.pk,
                "warehouse_id": warehouse.pk,
                "quantity": quantity,
                "uom_id": uom.pk,
                **extra,
            },
            format="json",
            HTTP_IDEMPOTENCY_KEY=str(uuid.uuid4()),
        )

    post.product, post.warehouse, post.partner, post.ream = product, warehouse, partner, ream
    return post


def _stock(goods):
    stock = Stock.objects.filter(product=goods.product, warehouse=goods.warehouse).first()
    return stock.quantity if stock else Decimal("0")


def _cost(goods):
    return Product.objects.get(pk=goods.product.pk).cost_price


def _movements(goods):
    return {
        tx.transaction_type: tx.amount
        for tx in PartnerTransaction.objects.filter(partner=goods.partner)
    }


def test_a_contribution_enters_at_the_agreed_value_in_base_units(goods):
    response = goods("CONTRIBUTION", "2", uom=goods.ream, unit_cost="5000")

    assert response.status_code == 200, response.content
    assert _stock(goods) == Decimal("1000")
    # El producto no tenía stock: su costo pasa a ser el del aporte, por hoja.
    assert _cost(goods) == Decimal("10")
    assert _movements(goods) == {Type.CAPITAL_CONTRIBUTION_INVENTORY: Decimal("10000")}
    entry = PartnerTransaction.objects.get(partner=goods.partner).journal_entry
    assert sorted((i.debit, i.credit) for i in entry.items.all()) == [(0, 10000), (10000, 0)]


def test_a_contribution_is_averaged_with_the_existing_stock(goods):
    goods("CONTRIBUTION", "100", unit_cost="10")
    goods("CONTRIBUTION", "100", unit_cost="30")

    assert _cost(goods) == Decimal("20")


def test_a_contribution_needs_a_value(goods):
    assert goods("CONTRIBUTION", "1").status_code == 400
    assert goods("CONTRIBUTION", "1", unit_cost="0").status_code == 400
    assert _stock(goods) == 0


def test_a_withdrawal_leaves_at_the_product_cost(goods):
    goods("CONTRIBUTION", "100", unit_cost="10")
    PartnerTransaction.objects.all().delete()

    # El valor enviado se ignora: la mercadería sale a lo que costó.
    response = goods("WITHDRAWAL", "40", unit_cost="999")

    assert response.status_code == 200, response.content
    assert _stock(goods) == Decimal("60")
    assert _cost(goods) == Decimal("10")
    assert _movements(goods) == {Type.PROVISIONAL_WITHDRAWAL: Decimal("400")}


def test_a_withdrawal_pays_dividends_first_and_the_rest_is_provisional(goods, monkeypatch):
    goods("CONTRIBUTION", "100", unit_cost="10")
    PartnerTransaction.objects.all().delete()
    monkeypatch.setattr(
        Contact, "partner_dividends_payable_balance", property(lambda self: Decimal("150"))
    )

    assert goods("WITHDRAWAL", "40").status_code == 200

    assert _movements(goods) == {
        Type.DIVIDEND_PAYMENT: Decimal("150"),
        Type.PROVISIONAL_WITHDRAWAL: Decimal("250"),
    }
    entry = PartnerTransaction.objects.filter(partner=goods.partner).first().journal_entry
    assert sorted((i.debit, i.credit) for i in entry.items.all()) == [(0, 400), (150, 0), (250, 0)]


def test_a_withdrawal_cannot_exceed_the_stock_of_the_warehouse(goods):
    goods("CONTRIBUTION", "10", unit_cost="10")
    empty = Warehouse.objects.create(name="Vacía", code="V985")
    Location.objects.create(location_type="INTERNAL", warehouse=empty, name="Interna V985")

    assert goods("WITHDRAWAL", "11").status_code == 400
    assert goods("WITHDRAWAL", "1", warehouse_id=empty.pk).status_code == 400
    assert _stock(goods) == Decimal("10")


def test_only_partners_and_compatible_units_are_accepted(goods):
    stranger = Contact.objects.create(name="Cliente", tax_id="33333333-3")
    other = UoM.objects.create(
        name="Litro 985",
        category=UoMCategory.objects.create(name="Vol 985"),
        ratio=1,
        uom_type="REFERENCE",
    )

    assert goods("CONTRIBUTION", "1", contact=stranger, unit_cost="10").status_code == 400
    assert goods("CONTRIBUTION", "1", uom=other, unit_cost="10").status_code == 400

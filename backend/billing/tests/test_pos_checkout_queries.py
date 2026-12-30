"""El cobro del POS no repite consultas por línea (ADR-0274).

Crear cada línea, su despacho y su movimiento escribe en varias tablas: el costo por línea no es
cero, pero tiene techo. Antes de ADR-0274 eran 56 consultas por línea en SQLite.
"""

from decimal import Decimal

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from accounting.models import Account, AccountingSettings, AccountType
from billing.services import BillingService
from billing.tests.test_pos_checkout_documents import pos  # noqa: F401  (fixture)
from inventory.models import Product, Stock
from inventory.testing import set_base_price

MAX_QUERIES_PER_LINE = 32
MAX_FIXED_QUERIES = 330


def _sell(count, env, pos):  # noqa: F811
    lines = []
    for index in range(count):
        product = Product.objects.create(
            name=f"P{count}-{index}",
            product_type=Product.Type.STORABLE,
            uom=env["uom"],
            category=env["service"].category,
            track_inventory=True,
            cost_price=Decimal("100"),
        )
        set_base_price(product, 1190)
        Stock.objects.create(product=product, warehouse=env["warehouse"], quantity=Decimal("50"))
        lines.append(
            {
                "product": product.id,
                "quantity": 2,
                "uom": env["uom"].id,
                "unit_price": 1000,
                "unit_price_gross": 1190,
                "tax_rate": 19,
            }
        )
    with CaptureQueriesContext(connection) as queries:
        invoice = BillingService._pos_checkout_internal(
            order_data={"customer": env["customer"].id, "lines": lines},
            dte_type="BOLETA",
            payment_method="CASH",
            payment_method_id=pos["cash"].id,
            delivery_type="IMMEDIATE",
            pos_session_id=pos["session"].id,
            user=pos["user"],
        )
    return invoice.sale_order, len(queries)


@pytest.mark.ci_gate
@pytest.mark.django_db
def test_checkout_queries_per_line_stay_bounded(env, pos):  # noqa: F811
    settings = AccountingSettings.get_solo()
    settings.default_expense_account = Account.objects.create(
        code="5.9.01", name="Costo", account_type=AccountType.EXPENSE
    )
    settings.storable_inventory_account = Account.objects.create(
        code="1.9.01", name="Existencias", account_type=AccountType.ASSET
    )
    settings.save()
    _sell(1, env, pos)  # contenidos y ajustes en caché

    _, one = _sell(1, env, pos)
    order, many = _sell(11, env, pos)

    order.refresh_from_db()
    assert order.total == Decimal(11 * 2380)
    delivery = order.deliveries.get()
    assert delivery.total_cost == Decimal(11 * 2 * 100)
    assert delivery.lines.filter(stock_move__isnull=False, unit_cost=100).count() == 11
    assert all(line.quantity_delivered == 2 for line in order.lines.all())
    assert not Stock.objects.filter(product__sale_lines__order=order).exclude(quantity=48).exists()
    assert one <= MAX_FIXED_QUERIES, one
    assert (many - one) / 10 <= MAX_QUERIES_PER_LINE, (one, many)

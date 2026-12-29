"""Analítica BI: valor de inventario sin N+1 y período respetado en modo asíncrono."""

from datetime import date
from decimal import Decimal
from unittest.mock import patch

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from finances.bi_analytics import BIAnalyticsService
from finances.tasks import generate_report_task
from inventory.models import (
    Location,
    Product,
    ProductCategory,
    StockMove,
    UoM,
    UoMCategory,
    Warehouse,
)

START, END = date(2026, 1, 1), date(2026, 6, 30)


@pytest.fixture
def stock(db):
    uom = UoM.objects.create(
        name="Unidad BI", category=UoMCategory.objects.create(name="BI"), ratio=1
    )
    main, other = (
        Location.objects.create(
            name=f"Interna {code}",
            warehouse=Warehouse.objects.create(name=f"Bodega {code}", code=code),
            location_type="INTERNAL",
        )
        for code in ("BI1", "BI2")
    )
    outside = Location.objects.create(name="Externa BI", location_type="VIRTUAL")
    routes = {"IN": (outside, main), "OUT": (main, outside), "TRANSFER": (main, other)}

    def make(code, category, cost, moves):
        product = Product.objects.create(
            name=code,
            code=code,
            category=category,
            uom=uom,
            product_type="STORABLE",
            track_inventory=True,
            cost_price=Decimal(cost),
        )
        for route, when, quantity in moves:
            source, destination = routes[route]
            StockMove.objects.create(
                product=product,
                uom=uom,
                date=when,
                quantity=Decimal(quantity),
                source_location=source,
                destination_location=destination,
            )
        return product

    return make


def test_inventory_value_is_entries_minus_exits(stock):
    paper = ProductCategory.objects.create(name="Papel BI")
    ink = ProductCategory.objects.create(name="Tinta BI")
    ProductCategory.objects.create(name="Vacía BI")
    after = date(2026, 7, 1)
    stock("BI-A", paper, "100", [("IN", START, "10"), ("OUT", END, "4"), ("IN", after, "50")])
    stock("BI-B", paper, "10", [("IN", START, "5"), ("TRANSFER", END, "2")])
    stock("BI-C", ink, "7", [("IN", START, "3")])
    stock("BI-D", ink, "7", [])

    inventory = BIAnalyticsService.get_bi_analytics(START, END)["inventory"]

    assert inventory["total_value"] == 671.0
    rows = {row["category"]: row for row in inventory["stock_distribution"]}
    assert rows["Papel BI"] == {"category": "Papel BI", "value": 650.0, "items": 2}
    assert rows["Tinta BI"] == {"category": "Tinta BI", "value": 21.0, "items": 1}
    assert "Vacía BI" not in rows


def test_query_count_does_not_grow_with_products(stock):
    category = ProductCategory.objects.create(name="Papel BI")

    def count():
        with CaptureQueriesContext(connection) as ctx:
            BIAnalyticsService.get_bi_analytics(START, END)
        return len(ctx)

    stock("BI-0", category, "1", [("IN", START, "1")])
    before = count()
    for i in range(1, 8):
        stock(f"BI-{i}", category, "1", [("IN", START, "1")])
    assert count() == before


def test_async_report_respects_the_period():
    with patch("finances.tasks.BIAnalyticsService.get_bi_analytics", return_value={}) as service:
        generate_report_task.run("bi_analytics", start_date="2026-01-01", end_date="2026-06-30")
    service.assert_called_once_with(START, END)

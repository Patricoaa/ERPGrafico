"""Lo que la gestión de variantes necesita del listado (#851): precio propio y LdM vigente."""

from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from inventory.models import PricingRule, Product, ProductCategory, UoM, UoMCategory
from production.models import BillOfMaterials

pytestmark = pytest.mark.django_db


@pytest.fixture
def env():
    uom = UoM.objects.create(
        name="Unidad", ratio=1, category=UoMCategory.objects.create(name="Unidad")
    )
    category = ProductCategory.objects.create(name="Impresos", prefix="IMP")

    def make(name, base=None, **kwargs):
        product = Product.objects.create(name=name, uom=uom, category=category, **kwargs)
        if base:
            PricingRule.objects.create(
                name="Precio base",
                product=product,
                layer=PricingRule.Layer.BASE,
                base_mode=base[0],
                operator="GE",
                min_quantity=0,
                uom=uom,
                fixed_price_gross=Decimal(base[1]),
            )
        return product

    client = APIClient()
    client.force_authenticate(
        user=get_user_model().objects.create_superuser(username="list", password="x")
    )
    template = make("Polera", ("FIXED", 1000), has_variants=True)
    return {"make": make, "client": client, "template": template}


def _rows(env, **params):
    params = params or {"parent_template": env["template"].pk, "is_active": "all"}
    response = env["client"].get("/api/inventory/products/", {**params, "page_size": 200})
    assert response.status_code == 200
    return {row["name"]: row for row in response.json()["results"]}


def test_each_variant_brings_its_own_base(env):
    env["make"]("Hereda", parent_template=env["template"])
    env["make"]("Propio", ("FIXED", 2380), parent_template=env["template"])
    env["make"]("Recargo", ("SURCHARGE", 300), parent_template=env["template"])
    rows = _rows(env)
    assert rows["Hereda"]["own_base"] is None
    bases = {
        n: (rows[n]["own_base"]["mode"], rows[n]["own_base"]["gross"])
        for n in rows
        if rows[n]["own_base"]
    }
    assert bases == {"Propio": ("FIXED", 2380.0), "Recargo": ("SURCHARGE", 300.0)}
    assert rows["Recargo"]["list_price_gross"] == 1300.0
    assert _rows(env, search="Polera")["Polera"]["own_base"] is None


def test_only_an_active_bom_counts(env):
    for name, active in (("Vigente", True), ("Anterior", False)):
        variant = env["make"](name, parent_template=env["template"])
        BillOfMaterials.objects.create(product=variant, name="LdM", active=active)
    env["make"]("Sin LdM", parent_template=env["template"])
    assert {name: row["has_active_bom"] for name, row in _rows(env).items()} == {
        "Vigente": True,
        "Anterior": False,
        "Sin LdM": False,
    }


def test_queries_do_not_grow_with_the_variants(env):
    def queries():
        with CaptureQueriesContext(connection) as captured:
            _rows(env)
        return len(captured)

    def add(prefix, count):
        for i in range(count):
            variant = env["make"](f"{prefix}{i}", ("FIXED", 10), parent_template=env["template"])
            BillOfMaterials.objects.create(product=variant, name="LdM", active=True)

    add("a", 2)
    before = queries()
    add("b", 6)
    assert queries() == before

"""Qué hace un producto, preguntado por atributo y no por tipo (ADR-0214).

Única fuente de las reglas «¿lleva stock?», «¿es un servicio?», «¿se entrega?». Antes
cada módulo tenía su tupla de tipos (`("SERVICE", "SUBSCRIPTION")`, a veces con
`CONSUMABLE`) y no coincidían entre sí. Un test estático impide volver a escribirlas
fuera de aquí, de `inventory/strategies/` y de las migraciones.

Cada regla tiene su versión para un objeto y su `Q` para consultas; `prefix` es la ruta
hasta el producto (`"product__"` desde una línea).
"""

from __future__ import annotations

from typing import TYPE_CHECKING

from django.db.models import Q

if TYPE_CHECKING:
    from inventory.models import Product

# Tipos sin entrega física ni stock: se prestan, no se despachan.
SERVICE_TYPES: tuple[str, ...] = ("SERVICE", "SUBSCRIPTION")
# Tipos cuyo stock puede moverse (si además el producto tiene `track_inventory`).
STOCK_MOVE_TYPES: tuple[str, ...] = ("STORABLE", "MANUFACTURABLE")


def is_service(product: Product) -> bool:
    """Se presta, no se entrega: sin stock, sin despacho, sin devolución física."""
    return product.product_type in SERVICE_TYPES


def is_deliverable(product: Product) -> bool:
    """Tiene entrega física (lleve o no stock)."""
    return not is_service(product)


def tracks_stock(product: Product) -> bool:
    """Sus entradas y salidas mueven stock valorizado."""
    return bool(product.track_inventory) and product.product_type in STOCK_MOVE_TYPES


def is_stocked_goods(product: Product) -> bool:
    """Bien comprado (no fabricado) con stock: el que se vende desde la bodega."""
    return product.product_type == "STORABLE" and bool(product.track_inventory)


def q_service(prefix: str = "") -> Q:
    return Q(**{f"{prefix}product_type__in": SERVICE_TYPES})


def q_deliverable(prefix: str = "") -> Q:
    return ~q_service(prefix)


def q_tracks_stock(prefix: str = "") -> Q:
    return Q(**{f"{prefix}track_inventory": True, f"{prefix}product_type__in": STOCK_MOVE_TYPES})

"""Registro de documentos imprimibles (ADR-0169 §3).

Cada app declara sus documentos en `{app}/printables.py` y los registra desde `AppConfig.ready()`:

    PrintableRegistry.register("sales.saleorder", queryset=printable_sale_orders, build=build_sale_order)

`queryset()` precarga todo lo que lee `build` (ADR-0118): el builder no ejecuta consultas.
Un label no registrado no es imprimible.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from typing import ClassVar

from django.db import models

from .blocks import PrintDocument


@dataclass(frozen=True)
class Printable:
    label: str
    queryset: Callable[[], models.QuerySet]
    build: Callable[[models.Model], PrintDocument]


class PrintableRegistry:
    _printables: ClassVar[dict[str, Printable]] = {}

    @classmethod
    def register(
        cls,
        label: str,
        *,
        queryset: Callable[[], models.QuerySet],
        build: Callable[[models.Model], PrintDocument],
    ) -> None:
        if label in cls._printables:
            raise ValueError(f"Printable '{label}' already registered.")
        cls._printables[label] = Printable(label=label, queryset=queryset, build=build)

    @classmethod
    def get(cls, label: str) -> Printable | None:
        return cls._printables.get(label)

    @classmethod
    def labels(cls) -> list[str]:
        return sorted(cls._printables)

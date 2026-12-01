"""Registro de documentos imprimibles (ADR-0169 §3).

Cada app declara sus documentos en `{app}/printables.py` y los registra desde `AppConfig.ready()`:

    PrintableRegistry.register("sales.saleorder", queryset=printable_sale_orders, build=build_sale_order)

`queryset()` precarga todo lo que lee `build` (ADR-0118): el builder no ejecuta consultas.
Un label no registrado no es imprimible.

Un documento que depende de un rango (libro mayor) declara `params`: recibe el querystring y
devuelve los argumentos de `build`, o levanta `PrintableParamsError` (→ 400).
"""

from __future__ import annotations

from collections.abc import Callable, Mapping
from dataclasses import dataclass
from typing import Any, ClassVar

from django.db import models

from .blocks import PrintDocument


class PrintableParamsError(ValueError):
    """Parámetros del documento inválidos o faltantes."""


ParamsParser = Callable[[Mapping[str, str]], dict[str, Any]]


@dataclass(frozen=True)
class Printable:
    label: str
    queryset: Callable[[], models.QuerySet]
    build: Callable[..., PrintDocument]
    params: ParamsParser | None = None


class PrintableRegistry:
    _printables: ClassVar[dict[str, Printable]] = {}

    @classmethod
    def register(
        cls,
        label: str,
        *,
        queryset: Callable[[], models.QuerySet],
        build: Callable[..., PrintDocument],
        params: ParamsParser | None = None,
    ) -> None:
        if label in cls._printables:
            raise ValueError(f"Printable '{label}' already registered.")
        cls._printables[label] = Printable(label=label, queryset=queryset, build=build, params=params)

    @classmethod
    def get(cls, label: str) -> Printable | None:
        return cls._printables.get(label)

    @classmethod
    def labels(cls) -> list[str]:
        return sorted(cls._printables)

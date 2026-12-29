"""
T-16 — core/strategies/totals.py
Patrón: P-02.A (TotalsStrategy)
Fase: F3 — Strategy Pattern + extracción de side-effects

Reemplaza el antipatrón:
    is_sales = self.__class__.__name__ in ['SaleOrder', 'SaleDelivery', 'DraftCart']
en core/mixins.py::TotalsCalculationMixin.recalculate_totals().

Cada documento declara su strategy como atributo de clase:
    class SaleOrder(TransactionalDocument, TotalsCalculationMixin):
        totals_strategy = GrossFirstTotals

    class PurchaseOrder(TransactionalDocument, TotalsCalculationMixin):
        totals_strategy = NetFirstTotals

El mixin luego delega:
    def recalculate_totals(self, commit=True):
        return self.totals_strategy().compute(self, commit=commit)

Ver: docs/50-audit/Arquitectura Django/30-patterns.md#p-02a--totalsstrategy
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from decimal import Decimal
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    # Evitar import circular en runtime; solo para type checkers.
    pass


class TotalsStrategy(ABC):
    """
    Estrategia de cálculo de totales para documentos cabecera+líneas.

    Contrato:
    - Recibe un ``document`` que expone un reverse manager ``lines`` con objetos
      que opcionalmente implementan ``calculate_subtotal()`` y tienen un campo
      ``subtotal`` y ``tax_rate``.
    - Calcula y, si ``commit=True``, persiste ``total_net``, ``total_tax``, ``total``
      usando ``document.save(update_fields=[...])``.
    - Retorna dict con los valores calculados: ``{'net': ..., 'tax': ..., 'total': ...}``.
    """

    @abstractmethod
    def compute(self, document, *, commit: bool = True) -> dict:
        """
        Calcula totales del ``document`` y opcionalmente los persiste.

        Args:
            document: instancia de un modelo con ``lines`` reverse manager y
                      campos ``total_net``, ``total_tax``, ``total``.
            commit: si True, llama a ``document.save(update_fields=[...])``
                    al terminar.

        Returns:
            dict con claves ``net``, ``tax``, ``total``.
        """
        ...

    @property
    @abstractmethod
    def invoice_field(self) -> str:
        """Nombre del campo FK en Invoice que apunta al documento origen."""
        ...


class GrossFirstTotals(TotalsStrategy):
    """
    Lógica Gross-first (ventas al consumidor final).

    Aplica a: ``SaleOrder``, ``SaleDelivery``, ``SaleReturn``.

    Las líneas ya tienen precio bruto (con IVA incluido). Se extrae el neto
    dividiendo por (1 + tasa). El IVA es la diferencia Bruto - Neto.

    Algoritmo idéntico al bloque ``if is_sales:`` que existía en
    ``TotalsCalculationMixin.recalculate_totals()`` (core/mixins.py:91-103).
    """

    invoice_field = "sale_order"

    def compute(self, document, *, commit: bool = True) -> dict:
        from accounting.utils import get_default_vat_rate

        total_sum = Decimal("0.00")
        tax_rate = get_default_vat_rate()

        # Sumar subtotales de cada línea
        for line in document.lines.all():
            if hasattr(line, "calculate_subtotal"):
                line.calculate_subtotal()
            total_sum += getattr(line, "subtotal", Decimal("0.00"))

        # La tasa se lee de la primera línea; todas deberían ser iguales (ver R-04)
        first_line = document.lines.first()
        if first_line and hasattr(first_line, "tax_rate"):
            tax_rate = getattr(first_line, "tax_rate", tax_rate)

        # Aplicar descuento global si el documento lo tiene (solo SaleOrder)
        total_discount = getattr(document, "total_discount_amount", Decimal("0.00"))
        document.total = max(Decimal("0"), total_sum - total_discount)

        # Extraer neto: Neto = Bruto / (1 + tasa%)
        divisor = Decimal("1") + (tax_rate / Decimal("100.0"))
        net_raw = document.total / divisor
        document.total_net = net_raw.quantize(Decimal("1"), rounding="ROUND_HALF_UP")

        # IVA = diferencia (evita acumulación de errores de redondeo)
        document.total_tax = document.total - document.total_net

        if commit:
            document.save(update_fields=["total_net", "total_tax", "total"])

        return {
            "net": document.total_net,
            "tax": document.total_tax,
            "total": document.total,
        }


def allocate_line_nets(document, lines) -> dict:
    """
    Neto por línea de un documento gross-first (ADR-0083, ficha documental).

    Las líneas guardan importes brutos (con IVA) y el neto solo existe a nivel documento
    (`total_net`, ya con el descuento global). Se reparte `total_net` en proporción al bruto de
    cada línea con redondeo de mayor resto: la suma de los netos por línea es exactamente
    `total_net`. Devuelve {line.pk: Decimal entero}.
    """
    lines = list(lines)
    gross = {line.pk: Decimal(getattr(line, "subtotal", 0) or 0) for line in lines}
    total_gross = sum(gross.values())
    total_net = Decimal(getattr(document, "total_net", 0) or 0)
    if not lines or total_gross <= 0:
        return {pk: Decimal("0") for pk in gross}
    raw = {pk: total_net * g / total_gross for pk, g in gross.items()}
    nets = {pk: value.to_integral_value(rounding="ROUND_FLOOR") for pk, value in raw.items()}
    remainder = int(total_net - sum(nets.values()))
    for pk in sorted(raw, key=lambda k: raw[k] - nets[k], reverse=True)[: max(remainder, 0)]:
        nets[pk] += 1
    return nets


class NetFirstTotals(TotalsStrategy):
    """
    Lógica Net-first (compras / documentos de proveedor).

    Aplica a: ``PurchaseOrder``, ``PurchaseReceipt``, ``PurchaseReturn``.

    Las líneas tienen precio neto (sin IVA). El IVA se calcula sobre el neto
    y se redondea al peso entero (requerimiento DTE SII chileno).

    Algoritmo idéntico al bloque ``else:`` que existía en
    ``TotalsCalculationMixin.recalculate_totals()`` (core/mixins.py:104-112).
    """

    invoice_field = "purchase_order"

    def compute(self, document, *, commit: bool = True) -> dict:
        from accounting.utils import get_default_vat_rate

        total_sum = Decimal("0.00")
        tax_rate = get_default_vat_rate()

        # Sumar subtotales de cada línea
        for line in document.lines.all():
            if hasattr(line, "calculate_subtotal"):
                line.calculate_subtotal()
            total_sum += getattr(line, "subtotal", Decimal("0.00"))

        # La tasa se lee de la primera línea
        first_line = document.lines.first()
        if first_line and hasattr(first_line, "tax_rate"):
            tax_rate = getattr(first_line, "tax_rate", tax_rate)

        document.total_net = total_sum

        # IVA sobre el neto, redondeado al peso (DTE SII)
        tax_raw = document.total_net * (tax_rate / Decimal("100.0"))
        document.total_tax = tax_raw.quantize(Decimal("1"), rounding="ROUND_HALF_UP")

        document.total = document.total_net + document.total_tax

        if commit:
            document.save(update_fields=["total_net", "total_tax", "total"])

        return {
            "net": document.total_net,
            "tax": document.total_tax,
            "total": document.total,
        }


def net_first_line_taxes(lines) -> list[tuple]:
    """``(línea, IVA)`` en pesos enteros, cuya suma es el IVA que calcula ``NetFirstTotals``.

    Redondea el IVA acumulado, no el de cada línea: así ninguna se aleja más de un peso de
    su IVA exacto y el asiento que lo reparte por producto cuadra con el documento.
    """
    result = []
    exact = rounded = Decimal("0")
    for line in lines:
        exact += line.subtotal * line.tax_rate / Decimal("100")
        total = exact.quantize(Decimal("1"), rounding="ROUND_HALF_UP")
        result.append((line, total - rounded))
        rounded = total
    return result

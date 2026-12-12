"""Re-derivación masiva de netos de precio de venta desde el bruto (ADR-0151).

Lo usa el comando ``audit_sale_prices``. Desde ADR-0163 el precio de venta vive solo en
``PricingRule`` (BASE y ajustes), así que es la única tabla auditada. No importa modelos: recibe
la clase. Usa ``bulk_update``, que omite ``save()`` y django-simple-history (aceptable: es una
corrección de datos derivados).
"""

from dataclasses import dataclass, field
from decimal import Decimal

from accounting.vat import sale_price_from_input

BATCH_SIZE = 500
SAMPLE_LIMIT = 20

# (campo neto, campo bruto)
PRICE_PAIR = ("fixed_price", "fixed_price_gross")


@dataclass
class ModelSummary:
    scanned: int = 0
    changed: int = 0
    samples: list = field(default_factory=list)  # (id, antes, después)


def _rederive_price(obj, net_f: str, gross_f: str, multiplier: Decimal) -> None:
    price = sale_price_from_input(
        gross=getattr(obj, gross_f) or None,
        net=getattr(obj, net_f) or None,
        multiplier=multiplier,
    )
    if price is not None:
        setattr(obj, net_f, price.net)
        setattr(obj, gross_f, price.gross)


def _rederive_model(model, multiplier: Decimal, apply: bool) -> ModelSummary:
    fields = list(PRICE_PAIR)
    summary = ModelSummary()
    pending = []

    def flush():
        if apply and pending:
            model.objects.bulk_update(pending, fields, batch_size=BATCH_SIZE)
        pending.clear()

    for obj in model.objects.only("pk", *fields).iterator(chunk_size=BATCH_SIZE):
        summary.scanned += 1
        before = tuple(getattr(obj, f) for f in fields)
        _rederive_price(obj, *PRICE_PAIR, multiplier)
        after = tuple(getattr(obj, f) for f in fields)
        if before == after:
            continue
        summary.changed += 1
        if len(summary.samples) < SAMPLE_LIMIT:
            summary.samples.append(
                (
                    obj.pk,
                    dict(zip(fields, before, strict=True)),
                    dict(zip(fields, after, strict=True)),
                )
            )
        pending.append(obj)
        if len(pending) >= BATCH_SIZE:
            flush()
    flush()
    return summary


def rederive_sale_prices(*, pricing_rule, multiplier: Decimal, apply: bool) -> dict:
    """Recalcula netos de ``PricingRule`` desde el bruto. Con ``apply=False`` no escribe nada."""
    return {pricing_rule.__name__: _rederive_model(pricing_rule, multiplier, apply)}

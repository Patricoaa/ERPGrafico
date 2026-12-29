---
id: 0271
title: Una sola fuente de asientos contables por tipo de documento
status: Accepted
date: 2026-12-29
author: core-team
---

# 0271 — Una sola fuente de asientos por documento

Issue #993. Reemplaza la parte de `DTEStrategy` del [ADR-0024](0024-strategy-pattern-services.md).

## Contexto

`DTEStrategy.make_journal_entry` se escribió para sustituir a `AccountingMapper`, pero nunca se conectó: solo la llamaban sus tests. Esos tests podían pasar aunque el asiento real estuviera mal.

Se compararon ambas versiones con los mismos documentos. Coinciden en ventas afectas y exentas, comprobante de pago y factura de compra. En la boleta de compra solo la versión en uso es correcta: suma el IVA al costo del producto, mientras que la otra trataba toda boleta como venta.

## Decisión

| Documento | Fuente del asiento |
|---|---|
| Factura, boleta y comprobante de venta | `AccountingMapper.get_entries_for_sale_invoice` |
| Factura y boleta de compra | `AccountingMapper.get_entries_for_purchase_bill` |
| Despacho y recepción | `AccountingMapper.get_entries_for_delivery` y `get_entries_for_receipt` |
| Notas de crédito y débito | `NoteCheckoutService._create_accounting_entry` |

- Se retira `DTEStrategy`, con sus validaciones, que tampoco usaba nadie.
- El prefijo visible y el código del SII, lo único en uso, quedan en la tabla `billing/dte_types.py`.
- Los tests comprueban el asiento guardado por los servicios (`billing/tests/test_document_journal_entries.py`).

## Consecuencias

- Un tipo de documento nuevo se agrega en `DTE_TYPES`; un test falla si falta.
- No cambia ningún asiento.

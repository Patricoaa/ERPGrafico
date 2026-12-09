---
id: 0202
title: Totales de documentos emitidos como regla medida
status: Accepted
date: 2026-12-09
author: core-team
---

# 0202 — Totales de documentos emitidos como regla medida

Issue #488 (primera entrega). Continúa [ADR-0177](0177-integridad-de-asientos-como-regla.md).

## Contexto

ADR-0177 fijó reglas para los asientos y dejó fuera los totales de documentos, el stock y la tesorería.
Antes de bloquear se midió: la suite de `sales`, `billing`, `purchasing`, `inventory`, `treasury`,
`production` y `tax` (1995 tests) con un plugin de solo lectura que revisaba cada documento al cierre del
test. 325 tests dejaron alguna violación, casi todas por datos armados a mano (totales fijos sin líneas,
líneas sin `recalculate_totals`, `Stock` sin movimientos). Los flujos por servicio (checkout POS,
`create_order_from_pos`) salieron limpios.

## Decisión

1. Las reglas de totales viven en `core/document_integrity.py` y son de solo lectura:
   **D1a** `total_net + total_tax = total`; **D1b** el total sale de la suma de líneas (ventas: `total` menos
   descuento global; compras: `total_net`); **D1c** sin líneas el total es 0.
2. Solo se revisan documentos que no están en borrador ni anulados. D1b no aplica a recepciones ni
   devoluciones de compra, cuyas líneas no guardan subtotal.
3. `audit_document_integrity` las informa como `DOC-D1a` a `DOC-D1c` y con `--strict` falla si hay alguna.
4. **No bloquean en CI** (a diferencia de G60): un bloqueo exigiría corregir unos 300 tests o abrir una lista
   de excepciones. Se bloquearán cuando los fixtures construyan documentos por sus servicios.

## Consecuencias

- Una base real puede auditarse hoy; la base de desarrollo no tiene documentos y no sirve para medir.
- Pendiente en #488: stock contra sus movimientos (S1), existencia negativa (S2, aún sin decidir si es un error)
  y extractos bancarios (T2). Los contadores de `POSSession` se descartan: las sesiones con libro de caja
  no los usan (ADR-0109).

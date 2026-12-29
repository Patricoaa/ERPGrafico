---
id: 0267
title: Las notas de crédito y débito se crean solo con el asistente; se retira `register_note`
status: Proposed
date: 2026-12-29
author: core-team
---

# 0267 — Se retira la ruta antigua de notas

**Relacionado:** issue #992, épica #997. **Cambia contrato:** API de ventas y de compras.

## Contexto

Había dos formas de crear notas: el asistente (`NoteCheckoutService`) y `register_note` en los pedidos de venta y de compra (`create_note`). Ninguna pantalla usaba la segunda; solo los datos de demostración y sus propios tests.

En ventas, la ruta antigua contabilizaba mal las devoluciones. Reproducido con tests:

- Producto con inventario: el stock volvía a bodega, pero no se revertía el costo de venta.
- Varios productos sin inventario: se revertía el costo solo del último.

El asistente registra el costo de cada producto que vuelve a bodega. Tiene un error propio, anterior a este cambio y pendiente aparte: `SalesReturnService.confirm_return` abona `stock_input_account` (puente de compras) antes que el costo de venta, y usa una sola cuenta de inventario para todos los productos.

## Decisión

1. Se eliminan `POST /api/sales/orders/{id}/register_note/` y `POST /api/purchasing/orders/{id}/register_note/`, con `create_note`, `BaseNoteService` y `NoteCreationSerializer`.
2. Se eliminan del frontend las funciones y mutaciones que las llamaban, incluidas dos que apuntaban a `/billing/invoices/{id}/register_note/`, una ruta que no existía.
3. Los datos de demostración crean su nota con el asistente.
4. Se retira sin período de aviso: no hay producción ni consumidores externos conocidos (mismo criterio que ADR-0198 y ADR-0225).

## Consecuencias

- Las notas ya creadas por esa vía no se modifican. Se reconocen porque no tienen `NoteWorkflow` y su asiento tiene la referencia `NOTE-<id>`. Si hubo devolución de mercadería en ventas, a su asiento le falta la reversa del costo.
- Una nota exige indicar las líneas de la factura que corrige; ya no se puede emitir por un monto global.

## Alternativas consideradas

- Corregir `create_note`: mantendría dos implementaciones de la misma regla contable.

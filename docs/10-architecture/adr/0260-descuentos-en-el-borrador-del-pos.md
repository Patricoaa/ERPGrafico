---
id: 0260
title: El borrador del POS guarda los descuentos de la venta
status: Proposed
date: 2026-12-28
author: core-team
---

# 0260 — El borrador del POS guarda los descuentos de la venta

## Contexto

El descuento global vivía solo en el navegador y no se reiniciaba: pasaba a la venta siguiente. Al corregirlo, recargar la página o retomar el borrador en otro equipo perdería el descuento, porque el borrador no lo guardaba. `DraftCart.total_discount_amount` existía, pero la API no lo recibía ni lo devolvía. Los descuentos por línea también se perdían.

## Decisión

1. `pos-drafts/` recibe y devuelve `total_discount_amount`. Ausente equivale a cero; un valor negativo o no numérico responde 400.
2. Cada ítem con descuento lleva `discount_percentage` y `discount_amount`. Un ítem sin descuento no lleva los campos.
3. Vaciar el carrito, terminar la venta o liberar el borrador pone el descuento global en cero. Cargar un borrador usa el suyo.
4. En el carrito, el descuento de una línea conserva su porcentaje al cambiar la cantidad o la unidad; el monto se recalcula.

## Consecuencias

- El cambio es aditivo y no requiere migración.
- `total_net` y `total_gross` del borrador siguen siendo la suma de las líneas sin descuentos.
- Con una aprobación de crédito pendiente, el servidor sigue aceptando solo cambios de `wizard_state`: el descuento no cambia.

## Alternativas descartadas

- **Guardar el descuento en `wizard_state`:** ese campo describe el checkout y es nulo mientras se arma el carrito.

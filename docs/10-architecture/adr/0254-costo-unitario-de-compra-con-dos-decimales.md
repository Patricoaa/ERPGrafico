---
id: 0254
title: El costo unitario de compra admite dos decimales
status: Proposed
date: 2026-12-27
author: core-team
---

# 0254 — El costo unitario de compra admite dos decimales

## Contexto

Las facturas de proveedor traen costos unitarios netos con decimales; el total de la línea va en pesos enteros. `PurchaseLine.unit_cost` tenía `decimal_places=0`: la API rechazaba el costo y no había forma de cuadrar la orden con la factura. `StockMove.unit_cost` e `InvoiceLine.unit_price` ya guardaban dos decimales.

## Decisión

1. `unit_cost` de las líneas de orden, recepción y devolución de compra pasa a `decimal_places=2`.
2. Los importes no cambian (ADR-0014): `subtotal` y `total_cost` son pesos enteros. Cada línea se redondea al peso con la mitad hacia arriba antes de sumar, y el IVA se calcula sobre el neto total.
3. La interfaz usa el mismo redondeo (`features/purchasing/utils/purchaseTotals.ts`), para que el monto a pagar coincida con el del servidor.

## Consecuencias

- La API acepta y devuelve `unit_cost` con dos decimales (`"100.50"`); antes, sin decimales.
- La migración amplía la escala de tres columnas y no cambia valores.
- El costo ponderado del producto (`cost_price`) sigue en pesos enteros.
- Las tablas muestran el dinero sin decimales, también el costo unitario.

## Alternativas descartadas

- **Aceptar el decimal y redondearlo al guardar:** el total no cuadraría con la factura.
- **Cuatro decimales:** el kardex y la factura guardan dos; se perdería precisión en el camino.

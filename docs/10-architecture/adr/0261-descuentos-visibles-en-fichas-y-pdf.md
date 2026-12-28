---
id: 0261
title: Las fichas y los PDF de venta muestran los descuentos
status: Proposed
date: 2026-12-28
author: core-team
---

# 0261 — Las fichas y los PDF de venta muestran los descuentos

## Contexto

La orden de venta y la factura guardan el descuento de cada línea y el global, pero sus fichas no los mostraban: el neto por línea ya los trae aplicados (ADR-0083) y se veía un precio menor sin explicación. El PDF de la orden tampoco los mostraba, y el de la factura solo el global. Además, el PDF de una factura de venta imprimía el importe con IVA en la columna «Subtotal neto».

## Decisión

1. La tabla de productos de la ficha de venta agrega la columna «Dto. (IVA incl.)» (porcentaje y monto) solo si alguna línea tiene descuento.
2. El recuadro de totales empieza con «Descuento global (IVA incl.)» cuando existe. Va antes del subtotal porque el subtotal ya lo trae aplicado.
3. Los PDF de orden y factura muestran el descuento de línea bajo el producto y el global como primera fila de los totales.
4. El PDF de una factura de venta reparte el neto del documento entre sus líneas, igual que la ficha y el PDF de la orden.
5. `discount_amount` de cada línea en el detalle de la factura es el de esa factura, no el de la línea completa de la orden.

## Consecuencias

- Los descuentos se muestran con IVA, como se ingresan en la caja, junto a precios netos; la etiqueta lo dice.
- No cambia ningún importe guardado.

## Alternativas descartadas

- **Convertir el descuento a neto:** no coincidiría con el que vio el cajero ni con el comprobante.
- **Columna siempre visible:** la mayoría de las ventas no tiene descuento.

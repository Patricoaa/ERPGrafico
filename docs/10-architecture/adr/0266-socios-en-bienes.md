---
id: 0266
title: Aportes de socios en bienes al valor acordado, retiros al costo del producto
status: Accepted
date: 2026-12-29
author: core-team
---

# 0266 — Aportes y retiros de socios en bienes

Issue #985.

## Contexto

Los asistentes de aporte y retiro ofrecen la opción «bienes», pero siempre fallaba: creaban un documento de inventario genérico, por una ruta rota que además no registraba el capital del socio. `StockService.process_partner_capital` sí registra las tres partes (stock, asiento y transacción del socio), pero solo lo usaba el POS, siempre al costo del producto.

Un producto sin stock tiene costo 0, así que un aporte valorado al costo del producto podía quedar en cero.

## Decisión

1. **Endpoint nuevo:** `POST /contacts/{id}/partner_goods_movement/`, idempotente, con el permiso `contacts.post_partnertransaction`. Usa `process_partner_capital`.
2. **El aporte entra al valor acordado** con el socio, que es obligatorio y va en la unidad elegida. El costo promedio del producto se pondera con la misma regla que en las compras (`StockService.update_average_cost`).
3. **El retiro sale al costo del producto.** Si se envía otro valor, se ignora.
4. **El retiro paga primero los dividendos pendientes** y el exceso es retiro provisorio, igual que en dinero. Antes, todo el valor se cargaba a dividendos. Rige también para el retiro desde el POS.
5. **Se rechaza** un retiro mayor que el stock disponible de la bodega, un producto sin control de stock y una fecha en un período cerrado.

## Consecuencias

- El movimiento se registra con la fecha del día; la pantalla no permite elegir otra.
- El costo promedio se redondea a pesos enteros, como en las compras. El asiento conserva el valor total acordado.

## Alternativas consideradas

- **Reparar la ruta genérica de documentos:** dejaría entrar stock sin el capital del socio.
- **Valorar el aporte al costo del producto:** el capital no reflejaría lo que el socio entregó, y sería cero en productos sin stock.

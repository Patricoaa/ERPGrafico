---
id: 0215
title: Tipos de producto por atributo (Bien, Fabricable, Servicio) y la recurrencia como contrato
status: Accepted
date: 2026-12-13
author: platform-team
---

# 0215 — Tipos de producto por atributo y la recurrencia como contrato

## Contexto

`Product.product_type` tiene cinco valores: `STORABLE`, `CONSUMABLE`, `MANUFACTURABLE`, `SERVICE` y
`SUBSCRIPTION` (#611). Dos de ellos no describen qué es el producto:

- `CONSUMABLE` es un almacenable con `track_inventory=False` forzado y otra cuenta de gasto por defecto.
  Existe porque la contabilidad de recepción y de notas decide con `strategy.tracks_inventory`, que
  depende del tipo, y no con `product.track_inventory`.
- `SUBSCRIPTION` es un servicio cuyo producto guarda los datos de **un** contrato: proveedor, monto,
  inicio, fin y día de pago. El modelo `Subscription` repite parte de esos datos y la señal
  `product_subscription_sync` los pisa desde el producto. El enlace con cada OC generada es texto en
  `notes`, y el período solo avanza cuando la OC se paga.

Odoo 17.4/18 dejó tres tipos (Goods, Service, Combo) y una casilla «Track Inventory». ERPNext no tiene
tipos: `is_stock_item` decide, y la recurrencia es un documento `Subscription` (cliente o proveedor)
que genera un documento por período, se pague o no. En los dos, el producto describe qué se compra o
vende y el contrato describe cuándo, cuánto y con quién.

## Decisión

1. **Tres tipos.** `STORABLE` (etiqueta «Bien»), `MANUFACTURABLE` y `SERVICE`. `CONSUMABLE` se migra a
   `STORABLE` con `track_inventory=False`; `SUBSCRIPTION` se migra a `SERVICE`. Se conserva el código
   `STORABLE` para que la migración sea solo de datos.
2. **El comportamiento se decide por atributo.** Un único módulo `inventory/product_traits.py` responde
   `tracks_stock(product)`, `is_service(product)`, `is_deliverable(product)` y
   `supports_returns(product)`. Contabilidad (recepción, factura, notas, DTE), entregas, recepciones y
   selectores lo usan; desaparecen las tuplas `("SERVICE", "SUBSCRIPTION")` repartidas por el código.
   El frontend las recibe en `capabilities` (ADR-0144) o en campos derivados del serializer.
3. **La cuenta del bien sin stock** sale de la estrategia por atributo: un `STORABLE` sin
   `track_inventory` usa `category.expense_account` y, si no hay, `default_consumable_account`
   (renombrada «Gasto — bienes sin control de stock»). Ningún asiento cambia con la migración.
4. **`Subscription` es el contrato.** Recibe del producto: monto, monto variable, período, tipo y día de
   pago, intervalo, fin, aviso de renovación y documento por defecto. `Product` pierde los 14 campos de
   suscripción y la señal de sincronización. Un producto `SERVICE` comprable puede tener cualquier
   número de contratos, con proveedores distintos.
5. **Un documento por período.** Cada período genera una OC enlazada por FK
   (`PurchaseOrder.subscription` + `subscription_period`, únicos salvo anuladas), se pague o no. El
   período avanza al **generar**, no al pagar. La deuda de varios períodos impagos se ve como varias OC
   vencidas. La OC usa el impuesto real del producto.
6. **Solo compras por ahora.** El contrato tiene `party` (contacto) y `direction` con un único valor
   `PURCHASE`; `SALE` queda reservado para cobrar servicios recurrentes a clientes sin rehacer el modelo.

## Consecuencias

- Cambia la API pública: el enum `product_type` pierde dos valores, los campos `subscription_*` y de
  pago salen de `/inventory/products/` y entran en `/inventory/subscriptions/`, y `next_payment_date`
  pasa a llamarse `next_period_date`.
- Las cuentas `default_subscription_expense_account` y `default_subscription_revenue_account` se
  retiran. La migración asigna la de gasto a las categorías de los productos migrados cuando sería la
  cuenta efectiva, o lo reporta si la categoría es mixta.
- `edit_policy` congela `product_type` cuando hay movimientos; la migración de datos lo salta con
  `QuerySet.update` y deja historial.
- ADR-0144 (segmentos de producto) y ADR-0148 (suscripciones por producto) se actualizan: el segmento
  `SUBSCRIPTION` pasa a ser `recurring = existe un contrato activo`.
- Plan de implementación: `docs/superpowers/plans/2026-12-13-611-tipos-de-producto-y-contratos.md`.

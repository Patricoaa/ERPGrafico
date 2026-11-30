---
id: 0164
title: El precio de venta se edita en un solo componente del producto; se retira la vista y el drawer de reglas de precio
status: Accepted
date: 2026-11-29
author: frontend-team
---

# 0164 — Editor de precio único, sin vista de reglas

**Relacionado:** ADR-0163 (precio de venta como reglas; este ADR cierra su punto 4 en la UI); ADR-0152 (pestañas de registro y `openEntity`); [deletion-policy](../../20-contracts/deletion-policy.md).

## Contexto

Tras ADR-0163 el precio de un producto es su regla BASE y sus ajustes, y se edita en el tab Precio del drawer de producto. Quedaban dos restos de la UI anterior:

- El editor tenía dos bloques: «Precio base» (modo Fijo/Abierto e importe) y, aparte, la tabla «Ajustes».
- Seguía la pantalla «Reglas de Precios» (`/inventory/products/pricing-rules`, `PricingRuleClientView`) con su `PricingRuleDrawer`, una segunda forma de editar ajustes fuera del producto y con otro momento de guardado.

Las reglas no tienen sentido fuera de su producto: siempre pertenecen a uno (no hay reglas por categoría en uso ni UI para crearlas) y se leen junto a su base.

## Decisión

1. **Un solo componente.** `ProductPriceEditor` es una tabla «Precio de venta» cuya primera fila es la base (modo Fijo/Abierto, bruto con su neto e IVA) y las siguientes sus ajustes, que se expanden para editarse. Con precio abierto la tabla muestra que el precio se pide en la venta, oculta los ajustes y deshabilita agregar (invariante I4 de ADR-0163).
2. **Sin vista ni drawer de reglas.** Se retiran la ruta `/inventory/products/pricing-rules`, su entrada de navegación, `PricingRuleClientView`, `PricingRuleDrawer`, la entidad `pricingRuleEntity`, `pricingRuleActions` y los hooks `usePricingRules` / `usePricingRuleMutations`. Las reglas heredadas se muestran en el editor sin enlace.
3. **Los enlaces a una regla abren su producto.** `openEntity("inventory.pricingrule", id)` (comentarios, auditoría) carga la regla y abre el drawer del producto al que pertenece.
4. **El endpoint se mantiene.** `/api/inventory/pricing-rules/` sigue disponible (lectura, historial y auditoría); la escritura de la UI va por `Product.pricing`.

Sin período de deprecación: no hay entorno productivo ni consumidores externos de la pantalla (ADR-0163 ya hizo el corte de datos en un solo paso).

## Consecuencias

- Un único lugar y un único guardado para el precio de venta.
- Ya no hay listado global de reglas; para revisar precios entre productos se usa la columna «Precio c/IVA» del listado de productos.
- Reglas por categoría: el motor las soporta, pero siguen sin UI. Si se necesitan, se editan desde la categoría con un ADR propio.

---
id: 0248
title: Reglas de precio para algunas variantes
status: Accepted
date: 2026-12-26
author: core-team
---

# 0248 — Reglas de precio para algunas variantes

Issue #851. Amplía [ADR-0163](0163-precio-de-venta-como-reglas.md).

## Contexto

Una regla de precio de una plantilla valía para todas las variantes que heredan su precio o le suman un recargo, y para ninguna con precio propio. No se podía dar un precio por cantidad solo a algunas, ni a una con precio propio: las variantes no admiten reglas.

## Decisión

1. **La regla sigue siendo de la plantilla y dice a quién aplica:** a todas las variantes que heredan (como antes) o solo a las elegidas (`selected_variants_only` + `variants`).
2. **Una regla con variantes elegidas:**
   - le gana a una general de la plantilla, sin importar la prioridad. El alcance queda: producto > variantes elegidas > plantilla > categoría;
   - vale aunque la variante tenga precio propio;
   - si fija un precio, ese es el final: no suma el recargo. Un descuento se aplica al precio de la variante.
3. **La marca es un campo aparte de la lista.** Si la lista queda vacía (se borran las variantes), la regla no vale para ninguna; nunca pasa a valer para todas.
4. **Solape.** Dos reglas con variantes elegidas chocan solo si comparten alguna. Una general y una con variantes elegidas nunca chocan.
5. **API.** `pricing.adjustments[i].variants` es `null` (todas) o una lista de ids; vacía o con variantes ajenas responde `400`, y ausente no cambia nada. En la ficha de una variante, `inherited_adjustments` incluye las reglas que la eligen.

## Consecuencias

- Con la base de la plantilla en precio abierto siguen sin admitirse reglas activas, tampoco para variantes elegidas (I4 de ADR-0163).
- El cargador de precios hace una consulta más, constante, solo si hay reglas de este tipo.
- Una variante creada después no entra sola en una regla con variantes elegidas.
- El historial guarda la marca, pero no qué variantes tenía la regla en cada momento.

## Alternativas descartadas

- **Reglas propias en cada variante:** el motor ya las leía, pero una regla para diez variantes serían diez copias que editar.
- **Lista vacía = todas:** borrar la última variante elegida extendería el precio a todas.

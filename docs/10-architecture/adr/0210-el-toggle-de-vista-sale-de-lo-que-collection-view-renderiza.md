---
id: 0210
title: El toggle de vista sale de las superficies que `Collection.View` renderiza, no del registro
status: Accepted
date: 2026-12-12
author: frontend-team
---

# 0210 — El toggle de vista sale de lo que `Collection.View` renderiza

**Enmienda:** [component-entity-view.md](../../20-contracts/component-entity-view.md) (fila `Collection.Toolbar`, `label`) y [component-collection-toolbar.md](../../20-contracts/component-collection-toolbar.md) (`LayoutToggle`). **Relacionado:** ADR-0087 (entity-view), ADR-0158 (barra de colección), ADR-0209, issue #682.

## Contexto

La vista de una colección se declaraba en dos sitios que nada obligaba a mantener coherentes:

- `views({ table, card })` en la definición de la entidad y los props `table` / `card` de `Collection.View`: qué superficies existen.
- `viewPolicy.availableViews` en `ENTITY_REGISTRY`: qué ofrece el toggle de `Collection.Toolbar`.

Consecuencias observadas: una tarjeta declarada e inalcanzable (`FiscalMatchClientView`: card declarada, policy solo `list`), y una caída silenciosa a `["table"]` cuando la entidad no tenía `viewPolicy`.

Se evaluó derivar el toggle de la **entidad** (que `views()` registre sus superficies). Se descartó tras medirlo: una misma entidad llama a `views()` varias veces para superficies distintas (`treasury.treasurymovement` tiene una lista con tarjetas y otra embebida solo tabla; varias entidades comparten label), y la última llamada ganaría. Qué superficies hay es propiedad de **cada `Collection.View`**, no de la entidad.

## Decisión

1. **`Collection.Toolbar` ofrece las superficies que su `Collection.View` renderiza.** `View` registra en el `Root` si recibió `card` (`useLayoutEffect`, el mismo patrón que `registerTableColumns`; sin fotograma con el toggle incompleto) y el toggle muestra `table`, más `card` si está registrada. Declarar `card` y que el toggle no la ofrezca deja de ser posible.
2. **`Collection.*` no lee `viewPolicy` ni `ENTITY_REGISTRY` para esto.** Se elimina `policyModes`.
3. **`kanban` / `timeline`** (los renderiza la propia página, `View` cede el paso) se ofrecen con el prop existente `Collection.Toolbar views={[…]}`; no es un prop nuevo. Hoy lo usa `WorkOrdersClientView`.
4. **El default es el argumento de la página:** `useCollectionViewMode(label, "card")`; omitido, es la tabla. `useViewMode` ya no lee el registro. El default es propiedad de la página, no de la entidad, por la misma razón del punto de arriba.
5. **`viewPolicy` se retira.** Se borra `ViewPolicy`, `EntityMetadata.viewPolicy` (70 entradas), `getViewOptions` y `audit-views.ts`/`.md` (obsoletos; citaban `createDomainCardView`). Los campos `cardComponent`, `gridLayout` y `cardVariant` no los leía nadie.

## Consecuencias

- El toggle y las superficies no pueden divergir. Sin cambios de comportamiento hoy: las 72 entradas del registro coinciden con los `Collection.View` que usan su label (verificado; el test de contrato del registro lo sigue exigiendo).
- No cambia el contrato de `Collection.Root` (sigue en 12 props, I13).
- Las 24 entradas con `defaultView: 'card'` pasaron a 18 llamadas explícitas `useCollectionViewMode(label, "card")` (6 entradas no tenían ninguna llamada). El test `collection-view-default.contract.test.ts` exige que no haya `viewPolicy` y que una página con default `card` renderice una tarjeta.

## Alternativas descartadas

- **Entidad como fuente (`entity.views()` registra y el toggle la consulta):** falla con entidades que llaman a `views()` varias veces (ver Contexto).
- **Pasar el objeto de `views()` a `Root`:** añade un prop a un componente que ya está en el máximo de 12.

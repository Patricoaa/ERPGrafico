---
id: 0171
title: Acciones de registro — una sola definición para la fila (tabla/card) y el ⋮ del drawer, con superficie por acción y permiso aplicado igual en ambas
status: Accepted
date: 2026-12-01
author: core-team
---

# 0171 — Acciones de registro: una sola definición para fila y drawer

**Enmienda:** [component-entity-drawer.md](../../20-contracts/component-entity-drawer.md) (§1, menú ⋮) y [component-entity-view.md](../../20-contracts/component-entity-view.md) (acciones de fila). **Relacionado:** ADR-0087 (entity-view), ADR-0170 (marco `EntityDrawer`). **Issue:** #419.

## Contexto

Las acciones de un registro (archivar, restaurar, pausar…) se declaraban dos veces, sin nada que las conectara:

- **Fila:** `createEntityActions` en cada feature (52 archivos), con la confirmación y la mutación dentro de la vista de lista.
- **Drawer:** una lista de `DocumentActionItem` armada a mano en cada drawer. En la mayoría de los drawers no existía.

El resultado: Bodega tenía dos confirmaciones distintas para Archivar, una con «Almacén» y otra con «Bodega». Unidad de medida archivaba desde la fila y no desde el drawer. La migración de ADR-0170 iba a multiplicar esa duplicación por cada drawer.

## Decisión

1. **Una definición.** Las acciones de un registro se declaran una vez con `createEntityActions`, en forma estructurada (`StructuredAction[]`).
2. **Superficie por acción.** `StructuredAction.surface`: `"row" | "drawer" | "both"`.
   - Por defecto, la navegación (`detail`, `view`, `hub`, `edit`) es `"row"`: dentro del drawer el usuario ya está en el registro.
   - El resto es `"both"`.
   - `onClick` recibe el evento como opcional, porque desde el ⋮ no hay evento de fila.
3. **Conversión al ⋮.** `toDrawerItems(actions)` produce los `DocumentActionItem` del drawer:
   - descarta la navegación, las acciones ocultas y los separadores;
   - marca como destructivas las de intent `destructive` y Archivar, que el ⋮ lleva al final.
4. **Permiso, igual en ambas superficies.** `useRecordActions(def, ctx, label)` (`@/features/_shared`) devuelve `{ forCollection, forDrawer }`.
   - Sin el permiso de cambio del label (`changePermissionOf`, ADR-0170), las acciones de escritura y las destructivas quedan visibles pero deshabilitadas, con el motivo «No tienes permiso para editar {entidad}».
   - La navegación y las lecturas no se bloquean: sin permiso, el registro se abre en vista.
   - Una única acción visible y deshabilitada va al menú, no a la flecha `ActionSingle`.
5. **Confirmación y mutación en un hook de la feature.** `use<X>RecordActions(): { ctx, dialogs }` es el dueño de la confirmación y la mutación. La vista de lista y el drawer lo llaman y montan `dialogs`. Las acciones masivas (`BulkAction`) quedan en la vista de lista: operan sobre una selección, no sobre un registro.

## Consecuencias

- Un drawer migrado a `EntityDrawer` no arma su ⋮ a mano para acciones que la fila también tenga: usa `forDrawer(record)`.
- Las definiciones legadas en JSX siguen funcionando en la fila. `structured()` devuelve `[]` para ellas, así que no llegan al drawer hasta convertirlas a forma estructurada.
- Las 52 definiciones existentes no cambian de comportamiento en la fila. Solo se ajustaron los cinco archivos que usaban el evento (`e?.stopPropagation()`).

## Enmienda (2026-12-01): permiso de borrado y `defaultAction`

- La acción `delete` se habilita con `<app>.delete_<modelo>` (DRF lo exige en DELETE); el resto de las acciones de escritura siguen con `change_*` del registry.
- `useRecordActions` expone `defaultAction(item)`: el clic de la única acción visible, `null` si está deshabilitada. No usar el `defaultAction` de la fábrica, que no pasa por el control de permisos.
- Las acciones de archivar leen solo hooks de mutaciones, sin cargar la lista.

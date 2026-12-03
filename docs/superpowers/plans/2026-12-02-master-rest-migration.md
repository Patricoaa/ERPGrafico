# Resto de `master` sobre EntityDrawer — plan por lotes

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Un PR por lote, contra `master`, sin apilar (la rama del lote se rebasa cuando el anterior se mergea).

**Goal:** migrar los 8 drawers `master` restantes (fase 5 de ADR-0170) con la receta del piloto `ContactDrawer` (PR #422): `docs/20-contracts/component-entity-drawer.md` §«Receta `master`».

**Spec:** `docs/superpowers/specs/2026-12-01-entity-drawer-archetypes-design.md` §4.2, §4.5, §4.6, §4.7. Receta por entidad: plan `2026-12-01-record-actions-and-catalog-migration.md` + piloto `2026-12-01-master-pilot-contact-drawer.md`.

## Receta por drawer (cada tarea la repite)
1. Backend: `EditLockDetailMixin` en el serializer del detalle + test en `core/tests/test_edit_lock.py` (RED→GREEN).
2. Registry: `changePermission` si el viewset no usa `change_<modelo>`; entrada en `entity-drawers.tsx` con `RecordDrawer … refetch` (`(record, pending)` → `recordPending`); el label entra al `it.each` ADR-0170 de `lib/__tests__/entity-drawers.record.test.tsx` (y al stub si usa otra prop).
3. Mutaciones del feature: invalidan solo el detalle `[endpoint, String(id)]` del registro guardado (no `invalidateRecordDetails` sin id); borrar excluye el id borrado.
4. Acciones: `<x>Actions` tipado sobre `Pick<T,…>`, `use<X>RecordActions` (archivar con `useArchiveRecordAction`, borrar con `useConfirmAction`), la lista usa `useRecordActions`. `delete` pide `delete_*` (ADR-0171).
5. Drawer: `EntityDrawer archetype="master"`; formulario en la pestaña `form: true, forceMount: true`; historial/colecciones sin `form`; controles que no son `input` nativo (grupos de radio en `div`, tarjetas) se bloquean con `ctx.readOnly || recordPending`; `showOverlay`/`boundary` cuando se abre desde un selector.
6. Llamadores: se quita `mode=`; el `…ById`/`…RecordDrawer` envoltorio se retira si `RecordDrawer` lo cubre.
7. Tests del drawer (creación, registro + ⋮, sin permiso, guardado, caso propio) y del hook de acciones.

## Lotes
| Lote | Drawers | Por qué juntos |
|---|---|---|
| A | `PartnerDrawer` (94L), `AccountDrawer` + `AccountRecordDrawer` (436L), `PosTerminalDrawer` + `ById` (378L) | Pequeños, un formulario con pocas pestañas; fijan los casos de «Record» y «ById» |
| B | `EmployeeDrawer` (613L), `UserDrawer` (813L) | Personas: muchas pestañas, roles/permisos y documentos |
| C | `TreasuryAccountDrawer` (494L), `ProductDrawer` + `ById` + `SubscriptionRecordDrawer` (846L), `BOMDrawer` + `BOMRecordDrawer` (991L) | Los más grandes; cada uno con su propio caso (línea de crédito anidada, variantes y precios, lista de materiales editable) |

Cada lote: tareas por drawer según la receta; cierre con `type-check`, `lint`, vitest completo, pytest de las apps tocadas, revisión final de un revisor nuevo (un pase de arreglos) y PR.

## Review Focus (todos los lotes)
- Controles personalizados dentro de `fieldset disabled` (no se bloquean solos): selectores de tarjetas, radios en `div`, botones de acción dentro del formulario.
- Abrir por enlace profundo sin fila: formulario inicializado una vez, sin parpadeo de permiso.
- Mutación de un registro no reinicia el formulario de otro abierto.
- Callers fuera del registro que aún pasen `mode=` o una fila parcial sin pedir el detalle.
- Permiso `change_*` distinto del por defecto del label (verificar contra el viewset, no suponer).

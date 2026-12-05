# Drawer de conteo: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** El usuario arma el conteo agregando y quitando líneas, sin el error de tipos en «Stock real».

**Architecture:** Agregar/quitar son acciones del viewset que delegan en `InventoryCountService` y persisten al instante. El frontend normaliza los decimales en `inventoryApi` y compone `EditableCollection` con `rowActions`.

**Tech Stack:** Django 5 + DRF, Next.js 16, TanStack Query, Vitest, pytest.

**Spec:** `docs/superpowers/specs/2026-12-04-drawer-conteo-design.md`

## Global Constraints

- Worktree `ERPGrafico-fix-conteo`, rama `fix/conteo-cuenta-ubicacion-stale`. **Sin commits** hasta que el usuario lo pida.
- Vistas ≤ 20 líneas; lógica en `services.py`; sin consultas por línea (cero N+1).
- Zero `any`; mutaciones solo en hooks; `@/lib/api` solo en `api/`.
- Textos de UI: «Igualar a stock teórico», «Añadir todos los almacenables», «Agregar producto», «Quitar línea — {producto}».

## Review Focus

- Agregar un producto ya presente (doble clic, dos pestañas): no se duplica la línea.
- Quitar una línea con cantidad sin guardar: «Guardar» no envía su id.
- Conteo sin líneas: no se puede aplicar (hoy quedaría APPLIED sin ajuste).
- Agregar/quitar en un conteo aplicado: el servidor rechaza.
- Agregar o quitar con otras cantidades sin guardar: esas ediciones se conservan.

---

### Task 1: Backend de líneas

**Files:**
- Modify: `backend/inventory/services.py` (`InventoryCountService`), `backend/inventory/views.py` (`InventoryCountViewSet`)
- Test: `backend/inventory/tests/test_inventory_count_lines.py` (nuevo)

**Interfaces — Produces:**
- `create_count(...)` ya no crea líneas; queda `IN_PROGRESS`.
- `add_line(*, count_id: int, product_id: int) -> None`
- `add_storable_lines(*, count_id: int) -> int` (cantidad añadida)
- `remove_line(*, count_id: int, line_id: int) -> None`
- `POST /api/inventory/counts/{id}/add_line/` `{product}` · `.../add_storables/` · `.../remove_line/` `{line_id}`; las tres devuelven el conteo serializado (vía `self.get_object()`, con anotaciones) y exigen `inventory.change_inventorycount`.

Reglas: solo `IN_PROGRESS` (`ValidationError`), con `select_for_update` sobre el conteo. Producto válido: `STORABLE`, `track_inventory`, activo, `has_variants=False`. `theoretical_qty` = `Stock` del producto en la bodega o 0; `unit_cost` y `uom_name` como hacía `create_count`. `add_line` de un producto presente: `ValidationError("El producto ya está en el conteo.")`. `add_storable_lines` omite los presentes, lee el stock en una sola consulta y usa `bulk_create`. `apply_count` sin líneas: `ValidationError("El conteo no tiene líneas.")`.

- [ ] **Step 1: Tests que fallan**
  - `test_new_count_starts_empty`: con stock > 0, `count.lines.count() == 0` y estado `IN_PROGRESS`.
  - `test_add_line_snapshots_stock`: stock 7 → `theoretical_qty == 7`, `counted_qty is None`; la segunda llamada lanza `ValidationError`.
  - `test_add_line_rejects_non_storable`: un `SERVICE` lanza `ValidationError`.
  - `test_add_storables`: incluye el de stock 0 (`theoretical_qty == 0`); excluye servicio, inactivo, plantilla con variantes y sin control de inventario; la segunda llamada devuelve 0.
  - `test_remove_line`: elimina solo la línea de ese conteo; el id de otro conteo lanza `ValidationError`.
  - `test_applied_count_rejects_changes` y `test_apply_empty_count_rejected`.
  - `test_endpoints`: las tres rutas responden 200 y `total_products` refleja el cambio.
- [ ] **Step 2:** `DEBUG=1 CACHE_BACKEND=locmem CHANNEL_BACKEND=locmem <venv>/python -m pytest inventory/tests/test_inventory_count_lines.py -q` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `... -m pytest inventory core/tests/test_zero_n_plus_one.py -q` → PASS.

### Task 2: Frontend

**Files:**
- Modify: `frontend/features/inventory/api/inventoryApi.ts`, `hooks/useInventoryCounts.ts`, `components/InventoryCountDetailDrawer.tsx`
- Test: `components/__tests__/InventoryCountDetailDrawer.test.tsx`, `api/__tests__/inventoryCounts.test.ts` (nuevo)

**Interfaces:**
- Consumes: las rutas de Task 1.
- Produces: `inventoryApi.addInventoryCountLine(id, productId)`, `addStorableCountLines(id)`, `removeInventoryCountLine(id, lineId)`; todas las funciones que devuelven un conteo convierten `theoretical_qty`, `counted_qty` (null se mantiene), `unit_cost` y `difference` a `number`. `useInventoryCountMutations()` suma `addLine({id, productId})`, `addStorables(id)`, `removeLine({id, lineId})` e `isEditingLines`, invalidando como `saveLines`.

Drawer: la sección sin `title` ni `icon` (desaparecen encabezado y separador). «Igualar a stock teórico» va en `Collection.Toolbar action`, solo en progreso; el pie pierde `leftActions`. `rowActions` con botón icono de papelera (solo en progreso) que además borra la edición pendiente. Bajo la tabla, solo en progreso: `ProductSelector` (`@/components/selectors`, `productTypes={['STORABLE']}`, `value={null}`, `excludeIds` memoizado, alta desde `onChange`) y botón `variant="outline"` «Añadir todos los almacenables», con toast de cuántos se añadieron. «Aplicar Conteo» deshabilitado sin líneas. Texto vacío: «Agrega los productos que vas a contar.»

- [ ] **Step 1: Tests que fallan**
  - API: con respuesta `{theoretical_qty: "10.0000", counted_qty: null}` se obtiene `10` y `null`.
  - Drawer: el botón «Igualar a stock teórico» está fuera del pie; no aparece el encabezado «Líneas de conteo».
  - Drawer: «Quitar línea — Papel» llama `removeLine({id: 5, lineId: 1})`; tras editar esa línea y quitarla, «Guardar (0)».
  - Drawer: añadir todos llama `addStorables(5)`; elegir en el selector (mockeado) llama `addLine({id: 5, productId: 9})`.
  - Drawer: sin líneas, «Aplicar Conteo» deshabilitado; aplicado, sin papeleras ni selector.
- [ ] **Step 2:** `npm run test -- features/inventory` (nvm 24) → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm run test -- features/inventory && npm run type-check && npm run lint` → sin errores.

# Acciones de registro unificadas (#419) y fase 4 de ADR-0170 — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que las acciones de un registro se declaren una sola vez y aparezcan igual en la fila (tabla/card) y en el ⋮ del drawer (#419), y migrar los drawers `catalog` restantes a `EntityDrawer` (fase 4).

**Architecture:**
- `createEntityActions` ya produce `StructuredAction[]` para la fila. Gana tres cosas:
  - una superficie por acción: la navegación es solo de la fila;
  - un conversor `forDrawer` a `DocumentActionItem[]`;
  - un hook `useRecordActions(def, ctx, label)` que deshabilita, con su motivo, las acciones de escritura cuando falta el permiso de cambio del label.
- Cada feature mueve la confirmación y la mutación de sus acciones a un hook `use<X>RecordActions()`, que devuelve `{ ctx, dialogs }`. La vista de lista y el drawer lo consumen por igual.
- Los drawers `catalog` se migran con la receta de spec §4.6, cada uno con sus llamadores.

**Tech Stack:** Next.js 16, TypeScript, TanStack Query, react-hook-form + Zod, Vitest + Testing Library; Django 5 + DRF, pytest.

**Spec:** `docs/superpowers/specs/2026-12-01-entity-drawer-archetypes-design.md` (§4.1 ⋮, §4.5, §4.6, §4.7 fase 4). Issue #419 hace de spec de las acciones unificadas.

## Global Constraints

- Las 14 invariantes de `CLAUDE.md`: cero `any`, tokens semánticos, import por barrel, sin `@/lib/api` ni `useQuery` en componentes, `StatusBadge` único renderizador de estado, formularios en `schema.ts`, cero N+1.
- Un cambio de contrato necesita ADR: **ADR-0171** «Acciones de registro: una sola definición para fila y drawer».
- §4.1: en el ⋮, las acciones destructivas van al final y separadas; una acción deshabilitada sigue visible, con su motivo.
- Motivo cuando falta permiso, igual en ambas superficies: «No tienes permiso para editar {título del registry en minúscula}».
- Los PRs no se apilan: la rama `feat/entity-drawer-catalog-phase4` sale de `feat/entity-drawer-archetypes` (#418) y su PR se abre contra `master` recién cuando #418 esté mergeado, después de rebasar.
- Vitest local con `--project '!storybook'`; Node 24 vía nvm.
- Pytest: `DEBUG=1 CACHE_BACKEND=locmem CHANNEL_BACKEND=locmem venv/bin/python -m pytest`, desde `backend/`.

## Review Focus

1. **Archivar desde el drawer:** después de confirmar, el ⋮ debe pasar a «Restaurar» sin reabrir el drawer (se invalida el detalle y el registro se recarga). → test en Task 2.
2. **Una sola acción visible y deshabilitada por permiso en la fila:** no puede dibujarse como la flecha clicable (`ActionSingle`); va al menú, deshabilitada. → test en Task 1.
3. **Llamadores con `mode="view"` explícito** (GroupDrawer, BankJournalDrawer, AbsenceDrawer): al migrar, el modo lo decide la política. Si un llamador quería solo lectura por otra razón, no debe volverse editable sin una decisión registrada. → cada task lo revisa y registra un Ruling.
4. **Drawer sobre otro drawer** (`CreditLineDrawer` se abre sobre `TreasuryAccountDrawer` con `boundary="screen"`): debe seguir encima. → `EntityDrawer` pasa `boundary`, con test en Task 5.
5. **Drawers con pestañas** (PayrollConcept, Absence, BankJournal): en vista, solo se deshabilitan las pestañas de formulario. → test en la task de cada uno.

---

### Task 1: Primitiva de acciones de registro y ADR-0171

**Files:**
- Modify: `frontend/components/shared/entity-actions.tsx`
- Create: `frontend/features/_shared/drawer/useRecordActions.ts`; export desde `features/_shared/drawer/index.ts` y `features/_shared/index.ts`
- Create: `docs/10-architecture/adr/0171-acciones-de-registro-fila-y-drawer.md`; agregar una línea al índice de ADRs
- Modify: `docs/20-contracts/component-entity-drawer.md` (sección del ⋮), `docs/20-contracts/component-entity-view.md` (acciones de fila)
- Test: `frontend/components/shared/__tests__/entity-actions.drawer.test.tsx`, `frontend/features/_shared/drawer/__tests__/useRecordActions.test.tsx`

**Interfaces:**
- Produces:
  - `StructuredAction` gana `surface?: "row" | "drawer" | "both"`. Por defecto vale `"row"` para `detail | view | hub | edit` y `"both"` para el resto.
  - `onClick` pasa a ser `(e?: React.MouseEvent) => void`. Los llamadores que usan `e` pasan a `e?.`.
  - `EntityActionsReturn<T, Ctx>` gana `structured(item: T, ctx: Ctx): StructuredAction[]`, que devuelve `[]` si la definición es JSX legada.
  - `toDrawerItems(actions: StructuredAction[]): DocumentActionItem[]`:
    - descarta las acciones con `surface: "row"`, las invisibles y los separadores;
    - `id` = `action`; la etiqueta y el icono salen de `ROW_ACTIONS` si no hay override;
    - `destructive` = intent `"destructive"` o acción `"archive"`.
  - `useRecordActions<T, Ctx>(def: EntityActionsReturn<T, Ctx>, ctx: Ctx, label: string)` devuelve `{ forCollection: (item: T, surface: "table" | "card") => ReactNode, forDrawer: (item: T | null | undefined) => DocumentActionItem[] }`:
    - deshabilita las acciones de intent `write` o `destructive` cuando `useAuth().can(changePermissionOf(label))` es falso, con `disabledReason` = el motivo de Global Constraints;
    - `forDrawer(null)` devuelve `[]` (creación).

- [ ] **Step 1: Write the failing tests**

`entity-actions.drawer.test.tsx`:
- `it("toDrawerItems descarta la navegación y conserva archivar como destructiva")`: con `[{action:"edit"},{action:"archive"}]`, el resultado tiene un único item `{ id: "archive", label: "Archivar", destructive: true }`.
- `it("surface: 'drawer' no aparece en la fila")`: con `[{action:"edit"},{action:"print", surface:"drawer"}]`, `forCollection(ctx)(item,"table")` dibuja `ActionSingle` («Editar»), no un menú.

`useRecordActions.test.tsx` (mock de `useAuth`):
- `it("sin permiso: archivar deshabilitado con motivo en fila y drawer; editar sigue habilitado")`: `forDrawer(item)[0]` tiene `disabled: true` y `disabledReason: "No tienes permiso para editar bodega"`. En la fila, el menú muestra Archivar deshabilitado y Editar habilitado.
- `it("una sola acción, deshabilitada por permiso, va al menú y no a la flecha")` (Review Focus 2): con una definición de solo `archive` y sin permiso, no hay botón `ActionSingle` y el menú tiene el item deshabilitado.
- `it("forDrawer(null) → []")`.

- [ ] **Step 2: Run — Expected: FAIL** (`toDrawerItems` / `useRecordActions` no existen)

Run: `npx vitest run --project '!storybook' components/shared/__tests__/entity-actions.drawer.test.tsx features/_shared/drawer/__tests__/useRecordActions.test.tsx`

- [ ] **Step 3: Implement** the Interfaces block above. `useRecordActions` aplica el permiso mapeando el `StructuredAction[]` de `def.structured(item, ctx)` antes de convertirlo. Las definiciones JSX legadas pasan sin tocar.

- [ ] **Step 4: Write ADR-0171 and update the contracts**
- ADR-0171, en el formato de ADR-0170: contexto (#419), decisión (la interfaz de arriba más el hook por feature `use<X>RecordActions(): { ctx, dialogs }`), consecuencias.
- `component-entity-drawer.md`: el ⋮ de un registro sale de `useRecordActions(...).forDrawer(record)`; nunca se arma a mano para acciones que la fila también tenga.
- `component-entity-view.md`: `surface` y `useRecordActions`.

- [ ] **Step 5: Run the tests above plus `npm run type-check` and the lint of the touched files — Expected: PASS / 0 errors.** Commit `feat(shared): acciones de registro con una sola definición para fila y drawer (ADR-0171, #419)`.

### Task 2: Bodega y Unidad de medida sobre la definición única

**Files:**
- Create: `frontend/features/inventory/hooks/useWarehouseRecordActions.tsx`, `frontend/features/inventory/hooks/useUoMRecordActions.tsx`
- Modify: `warehouseActions.tsx`, `uomActions.tsx` (si hace falta, tipar sobre los campos que leen); `WarehouseClientView.tsx`, `UoMClientView.tsx`, `WarehouseDrawer.tsx`, `UoMDrawer.tsx`
- Test: `features/inventory/components/__tests__/WarehouseDrawer.test.tsx`, `UoMDrawer.test.tsx`; `features/inventory/hooks/__tests__/useWarehouseRecordActions.test.tsx`

**Interfaces:**
- Consumes: `useRecordActions` (Task 1).
- Produces:
  - `useWarehouseRecordActions(): { ctx: WarehouseActionsCtx; dialogs: ReactNode }`, con la confirmación de archivar/restaurar y la mutación `archiveWarehouse` que hoy vive en `WarehouseClientView`.
  - `useUoMRecordActions(): { ctx: UoMActionsCtx; dialogs: ReactNode }`, igual para UdM.
  - Textos con el título del registry: «Bodega» (se retira «Almacén»).

- [ ] **Step 1: Write the failing tests**
- `WarehouseDrawer.test.tsx`: los tests de Archivar/Restaurar y de «sin permiso» siguen pasando. Agregar `it("archivar desde el ⋮ confirma, llama archiveWarehouse y el ⋮ pasa a Restaurar")` (Review Focus 1): el rerender con `is_active: false` muestra «Restaurar».
- `UoMDrawer.test.tsx`: `it("el ⋮ ofrece Archivar, igual que la fila")`.
- `useWarehouseRecordActions.test.tsx`: `it("la fila y el drawer usan la misma confirmación")`. `ctx.onArchive(w)` abre un único `ActionConfirmModal` (dentro de `dialogs`) titulado «Archivar bodega».

- [ ] **Step 2: Run — Expected: FAIL** (el hook no existe; UdM no tiene ⋮)

- [ ] **Step 3: Implement**
- Mover la confirmación y la mutación al hook.
- Las vistas de lista pasan `useRecordActions(warehouseActions, ctx, "inventory.warehouse").forCollection` a `Collection.Root actions`.
- Los drawers pasan `actions={recordActions.forDrawer(initialData)}` y montan `{dialogs}`.
- Borrar el modal propio de `WarehouseDrawer` y su `gate` de permiso (ahora lo aplica el hook).
- Las acciones masivas no cambian.
- Tipos: sin `as unknown as`. Si `initialData` no es `Warehouse`, la definición se tipa sobre `Pick<Warehouse, "id" | "name" | "is_active">`.

- [ ] **Step 4: Run** `npx vitest run --project '!storybook' features/inventory lib/__tests__/entity-drawers.record.test.tsx features/_shared` plus type-check — **Expected: PASS.** Commit `refactor(inventory): bodega y UdM usan la definición única de acciones (#419)`.

### Receta común de migración (Tasks 3–6)

Para cada drawer, en el mismo commit:
1. Aplicar la tabla de spec §4.6 completa: `EntityDrawer archetype="catalog"`, `form={{ id, pending, fields }}`, `Section` por bloque y sin `useDrawerMode`, `fieldset`, `FormSplitLayout` ni `overrideSubtitle`.
2. Mover el esquema a un `schema.ts` junto al drawer si todavía está inline. Pasar `recordPending` y `useInitializeDrawerForm({ …, recordPending })`.
3. En `ENTITY_REGISTRY`, agregar `changePermission` con el codename que exige el viewset del label. Hay que verificarlo leyendo `permission_classes` / `action_permissions` del viewset; si no calza con `{app}.change_{model}`, registrar un Ruling.
4. Si el label tiene una entrada en `ENTITY_DRAWERS`, debe usar `RecordDrawer refetch`, y el label pasa al `it.each` de ADR-0170 en `lib/__tests__/entity-drawers.record.test.tsx`.
5. Si la entidad tiene un `<x>Actions` con `createEntityActions`, aplicar el patrón de Task 2: hook `use<X>RecordActions`, más `forDrawer` y `forCollection`.
6. Llamadores: quitar `mode=`. Si un llamador pasaba `mode="view"` por otra razón que el permiso o el bloqueo, registrar un Ruling (Review Focus 3).
7. Tests por drawer, en `__tests__/<X>Drawer.test.tsx`:
   - creación → «Nueva {título}» y pie «Crear {título}»;
   - con registro → «Guardar cambios»;
   - sin permiso → aviso y campos deshabilitados;
   - si tiene acciones → el ⋮ muestra las mismas acciones que la fila;
   - si tiene pestañas → `form` solo en las de formulario.

   Los tests existentes del drawer se ajustan al marco: mocks de `AuthContext` y de `auditTypeForLabel`, y los textos del pie.

Verificación de cada task: `npx vitest run --project '!storybook' <features tocadas> lib/__tests__/entity-drawers.record.test.tsx`, `npm run type-check` y el lint de los archivos tocados. **Expected: PASS / 0 errors.**

### Task 3: Catálogos de inventario — UoMCategoryDrawer, CategoryDrawer, AttributeDrawer

**Files:** `features/inventory/components/{UoMCategoryDrawer,CategoryDrawer,AttributeDrawer}.tsx` y sus llamadores; `uomCategoryActions.tsx`, `categoryActions.tsx`, `components/attributeActions.tsx`; `lib/entity-registry.ts`; `lib/entity-drawers.tsx`.
- Labels: `inventory.uomcategory`, `inventory.category`, `inventory.attribute`.
- `CategoryDrawer` (460 líneas) usa `auditType="productcategory"`, porque su tipo de auditoría no calza con el label.
- [ ] Receta completa para los tres → commit `feat(inventory): categorías, categorías de UdM y atributos sobre EntityDrawer (ADR-0170)`.

### Task 4: Grupos y conceptos de nómina — GroupDrawer, PayrollConceptDrawer

**Files:** `features/users/components/GroupDrawer.tsx`, `features/settings/components/PayrollConceptDrawer.tsx` y sus llamadores; `groupActions` y `payrollConceptActions` (exportados por `features/settings`).
- `settings.group`: el viewset es `core/views.py:GroupViewSet` con `action_permissions`. El codename sale de ahí.
- `GroupDrawer` tiene un llamador con `mode=` (Review Focus 3).
- `PayrollConceptDrawer` tiene pestañas (Review Focus 5).
- [ ] Receta completa → commit `feat(settings): grupos y conceptos de nómina sobre EntityDrawer (ADR-0170)`.

### Task 5: Tesorería — DeviceDrawer, ProviderDrawer, CreditLineDrawer

**Files:** `features/treasury/components/{DeviceDrawer,ProviderDrawer}.tsx`, `features/treasury/credit-lines/CreditLineDrawer.tsx` y sus llamadores; `credit-lines/creditLineActions.ts`; `features/_shared/drawer/EntityDrawer.tsx`.
- Labels: `treasury.terminaldevice`, `treasury.terminalprovider`, `treasury.creditline`.
- Los viewsets son `PaymentTerminalDeviceViewSet` y `PaymentTerminalProviderViewSet` (`backend/treasury/views.py`).
- `EntityDrawer` gana `boundary?: "screen" | "container"`, que pasa al `Drawer`. Va documentado en el contrato §4.
- [ ] Test extra (Review Focus 4): `it("CreditLineDrawer sobre otro drawer usa boundary screen")`, que verifica que el `Drawer` recibe `boundary="screen"`.
- [ ] Receta completa → commit `feat(treasury): dispositivos, proveedores y líneas de crédito sobre EntityDrawer (ADR-0170)`.

### Task 6: Diario bancario y ausencias — BankJournalDrawer, AbsenceDrawer

**Files:** `features/finance/bank-reconciliation/components/BankJournalDrawer.tsx`, `features/hr/components/AbsenceDrawer.tsx` y sus llamadores.
- `finance.bankjournal` no calza con `{app}.change_{model}` (spec §4.3): el codename sale del viewset.
- Ambos tienen un llamador con `mode=` (Review Focus 3) y pestañas (Review Focus 5).
- [ ] Receta completa → commit `feat(finance,hr): diario bancario y ausencias sobre EntityDrawer (ADR-0170)`.

### Task 7: Código muerto, prueba de contrato y verificación

**Files:**
- Delete: `features/finance/components/TransactionNumberDrawer.tsx` y `features/settings/components/TerminalDrawer.tsx`, más sus exports de barrel. No tienen llamadores (verificado el 2026-12-01).
- Create: `frontend/lib/__tests__/entity-drawers.catalog.contract.test.ts`

- [ ] **Step 1: Write the failing test** `it("cada label catalog de §4.5 declara changePermission en ENTITY_REGISTRY")`, con la lista de los 12 labels catalog migrados (los 2 del piloto más los 10 de esta fase).
- [ ] **Step 2: Run — Expected:** pasa si las tasks 3–6 registraron todos; si falta uno, completarlo.
- [ ] **Step 3: Delete the dead code** (`deprecate-feature.md`: sin consumidores, borrado directo) y correr `npm run type-check`.
- [ ] **Step 4: Full verification**
  - `npx vitest run --project '!storybook' --maxWorkers=3` (completa);
  - `npm run type-check`, `npm run lint`;
  - pytest de `core` e `inventory` si se tocó el backend.
  - **Expected:** todo verde, o timeouts que pasan al correrlos aislados.
- [ ] **Step 5: Commit** `chore: retira drawers sin uso y fija la prueba de contrato catalog (ADR-0170)`. Push de la rama. El PR contra `master` se abre cuando #418 esté mergeado y la rama rebasada.

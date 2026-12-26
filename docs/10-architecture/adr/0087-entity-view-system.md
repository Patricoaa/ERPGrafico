---
id: 0087
title: Entity view system — semantic entity definitions + per-surface composition (replaces createEntityFields / AutoEntityCard / DataTable authoring)
status: Accepted
date: 2026-10-17
accepted: 2026-10-17 (Gate C, spike validated — docs/50-audit/Tablascards/05-prototype-report.md)
author: frontend-team
supersedes: 0078; partially 0054, 0055, 0056, 0057, 0059, 0066, 0067 (marked as each entity migrates, Phase 7)
---

# 0087 — Entity view system

**Related:** audit `docs/50-audit/Tablascards/` (00–04), ADR-0028 (drawer registry), ADR-0072 (dead export removal precedent), ADR-0078 (DataTable façade split, *Proposed*), ADR-0080/0086 (DocumentRef, canonical navigation), contracts `component-fields.md`, `component-card.md`, `component-datatable-views.md`, `component-contracts.md#datacell-primitives`, `export-formats.md`, invariants #6 and #13.

> **Accepted at Gate C (2026-10-17)** after the spike (`components/entity-view/`, branch `spike/entity-view-system`) rebuilt UoM, products, sale orders (with lines and the editable delivery surface) and purchasing (orders/notes modes) with zero `computed`/`renderCard`/inline columns.

## Context

The audit of 2026-10-16/17 measured the current presentation system and found 8 structural causes of rigidity (`01-rigidity-forensics.md`):

1. Closed value-type union resolved by a core `switch`. Anything outside it goes to `computed`: 51 occurrences, 40 % of them document references.
2. Layout inferred from type → role → zone → capacity, plus regexes on key names. Escaping it takes 43 `placement: 'detail'` and 12 `fieldRole` overrides.
3. Card and table are coupled through `placement`, even for line lists that have no card.
4. Per-row card identity and wiring cannot be expressed. The result is 44 `renderCard` wrappers (931 lines).
5. The schema describes values, not the collection. That leads to about 52 inline columns, 14 of them duplicating existing fields.
6. `DataTable` is a monolith: 57 props, 21 of them with 0–1 consumers, plus 21 raw tables in wizards, modals and reports.
7. Presentation has several sources of truth: `*Fields`, `entity-registry` presentation keys, duplicated maps and unused view policies.
8. Weak typing and scattered formatting: one visible bug (TC-012), `as any`, `as unknown as`, and inline `Intl`.

Gate A (2026-10-17) approved these causes, the common/frequent/specific requirement matrix (`02`), the a11y/performance/typing constraints (`03`), and export as a requirement.

## Decision (proposed: alternative C of `04-architecture-options.md`)

1. **Entity definition per feature (`defineEntity<T>()`).**
   - Semantic fields with typed accessors (`keyof T`, or a function returning the value type of the kind).
   - Field ids form a literal union, used by every layout, `exclude`, column and export reference.
   - Also declared here: facets, the export hook and formats, and modes.
2. **Open value-kind registry.**
   - `interface ValueKinds` is extended by module augmentation.
   - Each kind provides a pure `format`, an optional `sortValue` and a `render`.
   - The core ships the common and frequent kinds (text, code, number, quantity, money, flow, date, dateRange, status, hubStatus, contact, tags, progress).
   - Features register their own kinds. Example: `docRef` in `features/documents`, which keeps FSD intact.
   - No opaque `computed`.
3. **Layout declared per surface.**
   - `views({ table, card, kanban })` with explicit column order and card slots (`media`, `title`, `subtitle`, `meta`, `trailing`, `body` sections, `footer`).
   - No role, regex or capacity inference. Semantics are shared across surfaces; layout is not.
4. **Headless collection + compound surfaces.**
   - `useEntityCollection` wraps TanStack Table and URL state.
   - `Collection.Root/Toolbar/View/Table/Grid/Footer/Empty` are small components, each under a prop ceiling.
   - Specific needs are composed (slots, or a feature-owned surface component that receives the typed model), never added as props.
5. **Editable surface.** `EditableCollection` sits on react-hook-form field arrays. It provides typed inputs with row-derived accessible names, per-row caps, rules and eligibility, footer totals and bulk helpers, for the wizard and modal patterns P1/P2.
6. **Accessibility by construction.**
   - A single semantic `<table>` with a sticky `thead`, plus `aria-sort` and `aria-busy`.
   - The default action is a real link or button. Cards have no nested interactive elements.
   - `role="table"` replaces `role="grid"` in compact mode (approved at Gate A).
7. **Identity stays in `entity-registry`** (label, icon, URL, drawer). Presentation keys (`viewPolicy`, `cardConfig`, `workflow`, `partnerField`) move to entity definitions.
8. **Export.**
   - The entity declares `export: { hook, formats }`, and the toolbar passes the current filters to that hook.
   - The backend renders the file per `export-formats.md`: one hook per export, no generic `useExport`.
9. **Governance.**
   - A kind enters the core only when ≥3 entities from ≥2 features use it.
   - Core components have at most 12 props, enforced by a contract test.
   - Lint forbids formatting outside formatters, ad hoc `<table>` in features, and migrated code importing the legacy system.
   - Type tests check invalid configurations.
10. **Adoption by strangler.**
    - The spike lives in `components/entity-view/` with its own barrel, on branch `spike/entity-view-system`.
    - The legacy system is frozen (props-compat test) and coexists with the new one.
    - ~~`fromLegacyFields()` adapts schemas that have no `computed`.~~ **Amended 2026-10-18:** dropped. A runtime adapter turns typed field ids back into `string` (the TC-012 defect class) and saves little: the definition is ~10 % of a migration, the screen is the rest. Migration follows the recipe in `component-entity-view.md` §10.2.
    - Migration runs in waves (Phase 7 replan, `docs/50-audit/Tablascards/07-migration-matrix.md` §6); a ratchet test (`LEGACY_CONSUMERS`) lets the legacy consumer list only shrink. The legacy system is removed when it has zero consumers (ADR-0072 precedent). **Done 2026-11-26:** `DataTable` went with ADR-0159; `createEntityFields`, `DataTableColumnHeader`, the column factories and the `LEGACY_CONSUMERS`/`EXEMPT_CONSUMERS` ratchets were deleted once they had no consumers.

### Amendment 2026-10-18 · hierarchical rows (tree)

- `EntitySpec.tree = { children(row), defaultExpanded? }` declares a hierarchy on the entity (same row type). The table indents children under their parent, with a fold toggle in its first column and an expand/collapse-all control in that column's header; client pages hold whole branches (`paginateExpandedRows: false`); grouping does not apply to a tree; cards show the visible rows flat.
- **Exception to the ≥3 entities / ≥2 features rule, approved by the user (Gate D, oleada A3):** today one consumer (chart of accounts), with fiscal closures, financial statements and other folding views announced as the next ones.

### Amendment 2026-10-18 · collection states and client paging (oleada A1 code review)

- State precedence becomes `loading` → `ready` → `error` → `empty`: a failed background refetch with cached rows keeps the rows visible (legacy `DataTableView` parity). Before, every migrated list passing `error: isError` hid its data behind the error panel on a network blip.
- Client pagination sets `autoResetPageIndex: false` (as the legacy `DataTable` did) and clamps the page to the last existing one. With TanStack's default, a view that filters in render (`search.filterFn(rows)`) reset the page on every render and looped.

### Adjustments from the spike (part of this decision)

- **A1 · Self-registering extensions.** A feature extension exports a field builder (e.g. `docRef(f, accessor, opts)`) that registers its kind when used, so no runtime bootstrap is needed and cross-feature use goes through the owning feature's barrel. Found by the onboarding test.
- **A2 · Typed entity label.** `label` becomes a union of `entity-registry` keys (today it is `string`, so an unregistered label compiles without icon, drawer or URL).
- **A3 · Labelled hub.** `hubStatus` requires a readable `caption` (StatusBadge text) shown before the axis rings; table and card share one status vocabulary (Gate C).
- **No native `min`/`max` on editable inputs.** HTML constraint validation blocks the react-hook-form submit; caps are shown as a hint and validated by the zod schema.
- **Footer totals group by resolved options** (unit, currency); mixed units are never added.

### Adoption prerequisites (first batch of Phase 7)

| ID | Change | Where |
|---|---|---|
| R1 | `align` prop and inline (`span`) rendering in `DataCell` | `components/shared/DataTableCells.tsx` |
| R2 | Single missing-value marker "—" (secondary tone) in `DataCell` | same |
| R3 | Explicit dense-surface escape from the Fitts min-height rule | `app/globals.css:766-769`, `components/ui/button.tsx` |
| R4 | `EntityCard`: accessible selection label + `EntityCard.Meta` slot | `components/shared/EntityCard.tsx` |
| R5 | `getHubStatuses` typed against a minimal structural interface | `lib/workflow-status.ts` |
| R6 | Contrast of warning/success intents (1.2:1 and 2.5:1 measured) — **separate color ADR** | color tokens |
| R7 | Typed collection context and cast-free registry | `components/entity-view` |
| R8 | Typed entity label (A2) | `lib/entity-registry.ts` |

### Phase 6 outcome (2026-10-17) — specification and contracts

- **Contract:** [`component-entity-view.md`](../../20-contracts/component-entity-view.md) is the layer-20 contract for new and migrated code. `component-fields.md` and `component-datatable-views.md` are frozen (their visual tokens and the `?view=` URL key are inherited). `component-card.md` is unaffected: it documents the shadcn `Card`, not the entity card. Full specification: `docs/50-audit/Tablascards/06-spec.md`.
- **Invariants:**
  - #6 is widened to the `@/components/entity-view` barrel. Module augmentation of `core/value-kinds` is the only allowed internal path.
  - #13 is rewritten as "entity collections declared once, composed per surface; legacy frozen".
  - "Zero N+1" becomes #14 in all three headline lists. It was #13 in `docs/README.md` only (a pre-existing desync).
  - GOVERNANCE §4.1 is rewritten (rules 24–26), and rule 23 now carries the value-kind governance bar.
- **Guards:**
  - `eslint-rules/entity-view-guards.mjs`: `no-legacy-presentation`, `no-adhoc-format`, `no-adhoc-table`, `no-deep-import`.
  - The cross-feature pattern `@/features/*/entity-view/*`.
  - `lib/__tests__/entity-view.contract.test.ts`: ≤12-prop ceiling, frozen core kind set, entity file location and no casts, legacy props-compat ceilings (`DataTableProps` 57, `DataTableViewProps` 12, `AutoEntityCardProps` 22, `FieldType` 15), and an ad hoc table ratchet (23 files).
- **A1 applied:** `docRef` is exported from the `@/features/documents` barrel.
- **Specified, not yet built (Phase 7 batch 1):** URL state (`useCollectionUrlState`), typed label (R8), cast-free context (R7), mounting `EntityViewProvider` in the app shell, and the `fromLegacyFields()` adapter.

### Phase 7 amendments to the contract (2026-10-17/18, batches 1–3a)

All recorded in `component-entity-view.md`; each approved at its Gate D (`docs/50-audit/Tablascards/07-migration-matrix.md`):

- **Batch 1:** typed `EntityLabel` and `label | title` identity; inline kind renderers; controlled view + `useCollectionViewMode`.
- **Batch 2a:**
  - server sorting (`orderBy`, `orderingParam`);
  - `groupBy` + `GROUP_ROW_LIMIT`;
  - `Collection.BulkBar` and `Collection.Analytics`;
  - `emptyAction` / `onResetFilters`;
  - `actions(row, surface)` + `createEntityActions().forCollection`.
- **Batch 2b:**
  - hub focus for cards in `panel` selection;
  - `useServerPage`;
  - **default sorting change:** with server pagination and no `sorting` option no header sorts (a single page is never reordered);
  - `Collection.Analytics` detected as a direct child of `Root`, and an `analytics` view without it falls back to the table.
- **Batch 2c:** `Collection.Toolbar` `action` slot (primary/create action). It wraps below the search on narrow screens instead of covering it (found at 390 px in Compras, Productos and UoM).
- **Batch 3a (Gate D lote 3, 2026-10-18):**
  - editable definitions gain `processed` (inputs that count as processing), `check(row, value)` (domain rule inside the schema) and `rowStatus(row, values)` (rendered by `StatusBadge`);
  - the pure half of the editable surface moves to `core/define-editable.ts` (no `@/components/shared` dependency), so definitions evaluated inside an import cycle find it initialized;
  - `focusFirstEditableError()` for the invalid submit handler, and a sticky first column;
  - **exception to the ≥3/≥2 rule, approved by the user:** text input and row-enabling selection (E2/E3) enter the core with 2 consumers (implemented in 3c);
  - the `docRef` builder has no runtime imports and is the first export of `@/features/documents`; the kind registers itself when the barrel is evaluated.

## Consequences

> **Enmienda (2026-11-25, [ADR-0158](0158-barra-de-coleccion-unificada.md)):** `Collection.Analytics` deja de ser un modo de vista (`analytics` sale de `CollectionViewMode` y `viewPolicy`) y se abre en un modal. `defineEntity` gana la sección `query`, y `Collection.Toolbar` arma la barra de colección desde ella.

### Positive
- The common case needs no custom code: about 29 pass-through `renderCard` and 43 placement overrides disappear.
- Specific needs live in the owning feature, with full typing.
- One formatter feeds table, card, subtitle and export, which makes format coherence enforceable.
- Invalid field references fail at compile time, so TC-012 can no longer happen.
- Wizard and modal tables get a shared, accessible contract.

### Negative
- Two systems coexist during migration.
- An adapter and lint guards are needed.
- Type-inference cost has to be measured (TY-7).
- Invariant #13 and the contracts `component-fields.md`, `component-card.md`, `component-datatable-views.md` and `component-contracts.md#datacell-primitives` must be rewritten (Phase 6).
- Invariant #6 may need widening if `@/components/entity-view` keeps its own barrel (decided at Gate C).

> **Enmienda (2026-11-26): celdas de opción y fecha en `EditableCollection`.** `EditableInput.kind` suma `"choice"` y `"date"`. Así se migran las tablas «cuánto procesar» que además piden, por fila, la unidad de medida (logística de notas, recepción en el checkout de compras) o una fecha (inicio de suscripciones).
>
> - **Valor:** las dos guardan un string en `textValues`, igual que `text`.
> - **`choice`:** toma sus opciones de `options(row)`. Las opciones asíncronas viajan en la fila (la pantalla las carga con un hook por lote), así la definición sigue siendo pura y de módulo.
> - **`date`:** usa `PeriodValidationDateInput`.
> - **Validación:** el esquema zod valida presencia, pertenencia y formato. No valida período cerrado: el aviso de período cerrado sigue siendo del input, como antes.
>
> Se descartó un selector libre (`render` por celda), porque reabre la puerta a celdas opacas (invariante 13).
>
> **Numpad en modo táctil (misma fecha).** `EditableCollection` acepta `numpad`. Cuando está activo y el equipo está en modo táctil (`useTouchMode`), las celdas numéricas quedan de solo lectura: un toque abre `NumpadModal` con el tope de la fila («Máximo» lo completa) y al confirmar se escribe el valor. Así migra el despacho parcial del checkout de venta (POS) sin perder el numpad. Es opcional porque fuera del POS el teclado del equipo basta.

> **Enmienda (2026-12-24): columna de texto ancha.** `EditableInput` suma `wide` (solo `"text"`): su columna toma el ancho libre de la tabla, que por defecto es de la primera. Lo usan las tablas donde se edita un nombre, que con el ancho fijo quedaba cortado.
>
> **Nombre como primera columna (misma fecha).** `EditableSpec` suma `trailing`: campos de solo lectura que van después de los inputs, para tablas cuya primera columna es la que se edita. `readOnly` vale también para `"text"`: la celda muestra el valor sin campo, y así una lista edita una sola fila a la vez. Cada fila lleva `data-row-key`, con el que la pantalla ubica la fila que recibe el foco. Lo usa la lista de variantes de un producto (#851).

> **Fila extendida (2026-12-25).** `EditableCollection` acepta `detail: { open, render }`: bajo cada fila cuya clave está en `open` se pinta una fila con `render(row)`, para datos que no caben en una celda. Quien usa la tabla decide qué filas se abren. Lo usa «Existencias y códigos» de las variantes (#851).

> **Tablas sin marco (2026-12-26).** `defineEditable` acepta `frame: "none"` y `FormLineItemsTable` la prop `frame="none"`: la tabla va sin borde ni esquinas redondeadas, igual que una `Collection` embebida (ADR-0137). Por defecto sigue `card`. Lo usan las tablas de la ficha de producto (#851).

## Alternatives considered

- **A. Single declarative schema + one generic `<EntityCollection>`.** Scored 80/100. Rejected because it moves the 57-prop monolith into configuration keys (anti-goal 1) and leaves specific cases without a path.
- **B. Pure headless composition, with per-entity JSX tables and cards.** Scored 71/100. Rejected because it loses "declare fields once" and format coherence, and puts custom code in every common case.
- **ADR-0078: façade split of `DataTable`.** Scored 46/100. It addresses only cause 6, and its blocking assumption (no vitest) no longer holds. On acceptance it becomes *Superseded*; its props-compat test is reused to freeze the legacy API.

## References

- `docs/50-audit/Tablascards/00-system-map.md`, `01-rigidity-forensics.md`, `02-entity-needs.md`, `03-constraints-and-references.md`, `04-architecture-options.md`
- Diagram: `docs/50-audit/Tablascards/diagrams/alt-c-hybrid.html`

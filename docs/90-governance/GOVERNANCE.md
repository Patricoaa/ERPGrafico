---
layer: 90-governance
doc: governance
status: active
owner: core-team
last_review: 2026-12-08
---

# GOVERNANCE — Project constitution

This file is the **single source** of project rules ([ADR-0176](../10-architecture/adr/0176-fuente-unica-de-reglas.md)). Every rule applies to every PR unless an accepted ADR waives it.

**How to read the tables**

- **ID** is permanent. Numbers are never reused; a missing number was retired or moved to [objectives.md](objectives.md).
- **Inv** marks the global invariants (`I1`–`I14`).
- **Estado** says whether something checks the rule, not whether it is mandatory:
  - `verificada`: an automatic control checks it and blocks the merge. The control may not cover every case.
  - `sin-verificar`: still mandatory, but it relies on whoever writes and reviews the change.
- **Control** lists the files that enforce the rule, relative to the repository root. `backend/core/tests/test_rules_registry.py` fails if a `verificada` rule points to a file that does not exist.

## 1. Type safety

| ID | Inv | Regla | Estado | Control |
|----|-----|-------|--------|---------|
| G1 | I1 | **Zero `any`** in TypeScript. Use Zod-derived types or `unknown` + type guard. | verificada | `frontend/eslint.config.mjs` |
| G3 | — | No `@ts-ignore` / `@ts-expect-error` without an inline comment citing the root cause. | verificada | `frontend/eslint.config.mjs` |
| G4 | — | No `non-null-assertion!` except in tests. | verificada | `frontend/eslint.config.mjs` |

Detail for G1: [zero-any-policy.md](zero-any-policy.md).

## 2. Naming

| ID | Inv | Regla | Estado | Control |
|----|-----|-------|--------|---------|
| G5 | — | React components: `PascalCase`. | sin-verificar | — |
| G6 | — | Hooks: `camelCase` with `use` prefix (`useSaleOrders`). | sin-verificar | — |
| G7 | — | Types / interfaces: `PascalCase`, no `I` prefix. | sin-verificar | — |
| G8 | — | Constants (config, enum-ish): `UPPER_SNAKE_CASE`. | sin-verificar | — |
| G9 | — | Files: match the exported symbol (`SaleOrder.tsx` exports `SaleOrder`). | sin-verificar | — |
| G10 | — | Feature folders are lowercase kebab-case, named after their domain. Do not create a second folder for a domain that already has one. | sin-verificar | — |
| G11 | I11 | **Component suffix must match the surface it renders** (`Drawer`, `Modal`, `Sheet`, `Wizard`, `ClientView`, `Report`, `View`, `Form`, `Step`…). Reports with `ReportToolbar` end in `Report`, never `View`. `FormModal` and `FormDrawer` are prohibited. | verificada | `frontend/eslint-rules/component-naming-suffix.mjs` |

Suffix table for G11: [naming-conventions.md](naming-conventions.md).

## 3. Visual system

| ID | Inv | Regla | Estado | Control |
|----|-----|-------|--------|---------|
| G12 | I2 | **No raw Tailwind colors** (`bg-red-500`), no literal hex/rgb in `className`/inline style, no `white`/`black` utilities. Semantic tokens only. | verificada | `frontend/eslint-rules/no-raw-tailwind-colors.mjs` |
| G13 | — | Primary color: Process Black K100 (`oklch(0 0 0)` light / `oklch(0.99 0 0)` dark) via `text-primary` / `bg-primary` (ADR-0070). Cyan is the **emphasis** accent. Layer 1 inks are **fixed** across light/dark; Layer 2 intents carry the dark-mode adaptation. `info` = blue, `accent` = neutral interaction surface, data-viz uses `--chart-1…6` (CMYK inks). Changing a Layer 1/2 value requires an ADR. | sin-verificar | — |
| G14 | — | `font-sans` (Onest) for body — única fuente del sistema. No existe `font-heading`. `font-mono` = JetBrains Mono (autoalojada vía `next/font/local`, `--font-jetbrains-mono`) para cifras, códigos y datos tabulares. | sin-verificar | — |
| G15 | — | Border radius default: `0.5rem`. No `rounded-xl` on form components without ADR. `rounded-full` limited to: `Badge.Hub` (status ring), avatar/entity icons, icon-only buttons, filter pills, skeleton circles, scrollbar thumbs, status dot indicators, notification bubbles (ADR-0069). Badges/chips use `rounded-sm` (ADR-0068); the only authorized badge relaxations are the audited exceptions in `component-chip.md` §Documented exceptions (ADR-0069). `rounded-none` only permitted in: nested analytics cards (within a Card container), segmented toolbar buttons, underline tabs, error boundary containers, specific skeleton presets. | sin-verificar | — |
| G16 | — | 4pt grid: padding/margin/gap use the Tailwind spacing scale (steps of 4px). Form rhythm follows `FormStack` / `FormGrid` (ADR-0172). | sin-verificar | — |
| G17 | — | Minimum interactive height: 40px (`--hit-min`; 48px with `data-input="touch"`). Controls with an explicit height role (`h-control-*` / `size-control-*`, ADR-0142) take their role height and are exempt from the floor on fine pointers; on touch every role is floored to 48px (`--hit-role-min`). Transitional: literal `h-7`/`h-8`/`h-9` on interactive controls stay exempt until migrated. Single exception (ADR-0087 R3): buttons inside a dense data surface marked `data-density="compact"` (entity-view tables) are exempt **only with a fine pointer**; with `pointer: coarse` the 40px target applies. Enforced in `app/globals.css` (Interaction Guards). | sin-verificar | — |
| G18 | — | Theme source of truth: `frontend/app/globals.css`. No theme changes elsewhere. | sin-verificar | — |

Contracts: [color-system.md](../20-contracts/color-system.md), [geometry-surfaces.md](../20-contracts/geometry-surfaces.md), [density-system.md](../20-contracts/density-system.md). Primary color decision: [ADR-0070](../10-architecture/adr/0070-primary-process-black.md).

## 4. Component rules

| ID | Inv | Regla | Estado | Control |
|----|-----|-------|--------|---------|
| G19 | I7 | `StatusBadge` is the ONLY authorized status renderer. | verificada | `frontend/eslint-rules/status-must-use-statusbadge.mjs` |
| G20 | I8 | All shared components handle `loading` (Skeleton), `empty` (EmptyState) and `error` (toast). | sin-verificar | — |
| G21 | — | Shared components are documented in `20-contracts/component-*.md` with a full prop table. | sin-verificar | — |
| G22 | — | `components/ui/` is the Shadcn base: change it only for cross-cutting reasons (theme, accessibility, upgrades). Product-specific behavior extends it in `components/shared/`. | sin-verificar | — |
| G23 | — | Promotion to `components/shared/` requires ≥3 consumers + contract entry. The same bar applies to the entity-view core: a value kind enters `components/entity-view/` only when ≥3 entities from ≥2 features use it; otherwise it stays a feature extension (ADR-0087). | sin-verificar | — |
| G57 | I6 | **Shared components are imported via barrel only** (`@/components/shared` or `@/components/entity-view`), never the file path. Only exception: module augmentation of `@/components/entity-view/core/value-kinds` by feature value kinds. | verificada | `frontend/eslint.config.mjs`, `frontend/eslint-rules/entity-view-guards.mjs` |

## 4.1 Entity presentation (ADR-0087)

| ID | Inv | Regla | Estado | Control |
|----|-----|-------|--------|---------|
| G24 | I13 | **An entity's collection presentation is declared once** with `defineEntity<T>()` in `features/<feature>/entity-view/<entity>.entity.ts` (`.tsx` only when it declares JSX). Every table, card grid, embedded list and wizard/modal batch-edit table renders it with `@/components/entity-view` (`Collection.*`, `EditableCollection`, `CollectionModes`). Layout is declared per surface (`views({ table, card })`); semantics are shared, layout is not. | verificada | `frontend/eslint-rules/entity-view-guards.mjs`, `frontend/lib/__tests__/entity-view.contract.test.ts` |
| G25 | I13 | **No opaque escapes.** Specific needs are a feature value kind (module augmentation + self-registering builder, exported from the feature barrel) or a typed card section (`body: { kind: "custom" }`). Forbidden in entity-view code: `computed`, `renderCard`, inline JSX columns, `as any` / `as unknown as`, ad hoc `<table>`, and `Intl` / `toLocale*String` formatting outside the kind formatters. Core components keep ≤ 12 props. | verificada | `frontend/eslint-rules/entity-view-guards.mjs`, `frontend/lib/__tests__/entity-view.contract.test.ts` |
| G26 | I13 | **The legacy presentation system is retired** (`createEntityFields` / `*Fields.ts` / `toColumns()`, `AutoEntityCard`, `DataTable` / `DataTableView`, `renderCard` / `renderCustomView`): removed on 2026-11-26 (ADR-0087, ADR-0159). Do not reintroduce it. | verificada | `frontend/eslint-rules/entity-view-guards.mjs` |

Contract: [component-entity-view.md](../20-contracts/component-entity-view.md).

## 5. Hook rules

| ID | Inv | Regla | Estado | Control |
|----|-----|-------|--------|---------|
| G27 | — | Hook names: `use[Entity][Action]`. Return domain-named properties (`orders`, not `data`). | sin-verificar | — |
| G29 | — | Loading flags: `isLoading` (initial), `isFetching` (refetch), `isCreating` / `isUpdating` / `isDeleting`. | sin-verificar | — |
| G30 | I5 | No `useQuery` / `useMutation` directly in components. Wrap them in a feature hook. | verificada | `frontend/eslint.config.mjs` |
| G31 | I4 | `@/lib/api` is importable only from the data layer: `features/**/api.ts`, `features/**/api/*`, `features/**/hooks/*`, `/hooks/*` and `lib/*`. Importing only its `AUTH_*_EVENT` names is allowed anywhere. | verificada | `frontend/eslint-rules/fsd-no-api-in-component.mjs` |

## 6. Forms

| ID | Inv | Regla | Estado | Control |
|----|-----|-------|--------|---------|
| G32 | I9 | All forms use `react-hook-form` + `zodResolver`; the TS type is `z.infer` of the schema. | verificada | `frontend/eslint-rules/forms-must-use-hook.mjs` |
| G34 | — | The backend serializer is authoritative; the frontend Zod schema mirrors it. | sin-verificar | — |

## 7. FSD boundaries

| ID | Inv | Regla | Estado | Control |
|----|-----|-------|--------|---------|
| G35 | I3 | A feature never imports internals from another feature. Use the barrel `index.ts` or promote to `/shared`. | verificada | `frontend/eslint-rules/fsd-no-cross-feature-internals.mjs` |
| G36 | — | `app/*` imports only feature barrels, not internals. | verificada | `frontend/eslint.config.mjs` |
| G61 | — | The frontend runtime import graph has no cyclic component (ADR-0180): type-only imports and dynamic `import()` / `React.lazy` do not count. | verificada | `frontend/lib/__tests__/import-cycles.contract.test.ts` |

## 8. Backend layering

| ID | Inv | Regla | Estado | Control |
|----|-----|-------|--------|---------|
| G38 | I10 | Views ≤20 lines per action. Business logic goes in `services.py`. | verificada | `backend/core/tests/test_architectural_invariants.py` |
| G40 | — | Every viewset is protected by the default permission class (`StandardizedModelPermissions`). Declare `permission_classes` only to depart from it, and say why. | verificada | `backend/core/tests/test_rbac_action_coverage.py` |
| G41 | — | Multi-table writes are wrapped in `transaction.atomic()`. | sin-verificar | — |
| G42 | — | Async side effects go through Celery — never synchronous in the request path when >300ms. | sin-verificar | — |
| G43 | I14 | **Zero N+1**: a list endpoint's query count does not grow with its rows, whatever the path (serializer, model property, manager chain). No ORM queries inside any `Serializer` or `SerializerMethodField`. A selector preloads only what the response reads, and write actions do not use its computed values. Object graphs are created in `services.py` under `@transaction.atomic`. | verificada | `backend/core/tests/test_list_query_coverage.py` |

Detail for G43, including the tests that gate the covered endpoints: [zero-n-plus-one-policy.md](zero-n-plus-one-policy.md) (ADR-0118).

## 8.1 Accounting integrity (ADR-0177)

| ID | Inv | Regla | Estado | Control |
|----|-----|-------|--------|---------|
| G59 | — | A journal entry is published only through `JournalEntryService.post_entry`. The paths that already publish outside it are frozen in a list that only shrinks. | verificada | `backend/core/tests/test_posting_paths_frozen.py` |
| G60 | — | An entry that affects balances has equal debit and credit, at least two lines, no negative amount and no line with both. | verificada | `backend/accounting/integrity.py`, `backend/core/tests/ledger_guard.py` |
| G62 | — | Lines of an entry that affects balances are never created, changed or deleted: void or reverse the entry (ADR-0200). `bulk_create` and `QuerySet.update()` are not covered. | verificada | `backend/accounting/immutability.py`, `backend/accounting/tests/test_posted_items_immutable.py` |

How the test guard works and its exceptions: [testing.md](../40-quality/testing.md).

## 9. API contracts

| ID | Inv | Regla | Estado | Control |
|----|-----|-------|--------|---------|
| G45 | — | Money fields: `DecimalField`. Transactional document totals use `decimal_places=0` (CLP has no minor unit, ADR-0014). Canonical names: `total_net`, `total_tax`, `total`. Render only via `MoneyDisplay`. **No `_cents` integer convention.** | sin-verificar | — |
| G46 | — | IDs: integer auto-increment PK (no UUID, ADR-0016 anti-goals). The business identifier is exposed as `number` / `display_id` and formatted via `ENTITY_REGISTRY` (`entity-identity.md`). | sin-verificar | — |
| G47 | — | Dates (ADR-0272): a calendar day is `YYYY-MM-DD`; an instant is ISO-8601 with an explicit offset, whichever it is. Never naive datetimes. The day of an instant, and "today", are those of `America/Santiago`: `timezone.localdate()` in the backend, `@/lib/business-date` in the frontend. Never cut the day out of the text or take it from the device. A date the user does not choose is not sent: the server sets it. In the frontend `new Date("YYYY-MM-DD")` is prohibited: use `new Date(y, m-1, d)` or `parseDateOnly`. Frontend side checked by ESLint `dates/*`; helpers: `parseDateOnly`, `formatPlainDate`, `formatDateWith`, `formatTimeWith` (`@/lib/utils`). | verificada | `backend/pytest.ini`, `backend/core/tests/test_no_utc_today.py`, `frontend/eslint-rules/date-handling.mjs` |
| G48 | — | Breaking API change: ADR + parallel period. Versioning is unified SemVer across FE+BE (ADR-0012); there is no per-URL `/api/vN/` versioning. | sin-verificar | — |
| G58 | I12 | **Changing a contract (layer 20), public API, or a global invariant requires an ADR.** | sin-verificar | — |

## 10. State

| ID | Inv | Regla | Estado | Control |
|----|-----|-------|--------|---------|
| G49 | — | Entity states are defined in `20-contracts/state-map.md`. Single source of truth. | sin-verificar | — |
| G51 | — | Invalid transitions return 409 Conflict. | sin-verificar | — |

Contract: [state-map.md](../20-contracts/state-map.md).

## 11. Testing

| ID | Inv | Regla | Estado | Control |
|----|-----|-------|--------|---------|
| G52 | — | CI enforces a minimum frontend coverage (50% lines, 40% branches). The minimum only goes up. | verificada | `frontend/vitest.config.ts` |
| G53 | — | Flaky test = bug. No permanent `@skip`. | sin-verificar | — |
| G54 | — | Tests co-located with source. | sin-verificar | — |

## 11.1 Complexity (ADR-0270)

| ID | Inv | Regla | Estado | Control |
|----|-----|-------|--------|---------|
| G63 | — | A new function stays within the cyclomatic complexity limit: 15 in the backend, 25 in the frontend. The existing exceptions are frozen in a list whose values only go down. | verificada | `.github/scripts/complexity_ratchet.py`, `backend/complexity-baseline.json`, `frontend/complexity-baseline.json` |

What to do when it fails: [complexity-limit.md](complexity-limit.md).

## 12. Security

| ID | Inv | Regla | Estado | Control |
|----|-----|-------|--------|---------|
| G55 | — | PRs touching auth / permissions / uploads are reviewed by the repository owner before merging. | sin-verificar | — |
| G56 | — | Never log or transmit secrets / PII in plaintext (see `40-quality/security.md`). | sin-verificar | — |

## Amendment

Changes to this document require an ADR and the repository owner's approval.

## What CI enforces today

`master` requires a PR with these checks green (`.github/workflows/pipeline.yml`):

- **Frontend:** `npm audit` (high), ESLint errors, complexity limit, type check, tests with coverage minimum, build.
- **Backend:** `pip-audit`, Ruff (undefined names, a fail-closed total-findings ratchet, and a new-line diff gate on PRs), complexity limit, Django checks, migration check, `pytest` (including the `ci_gate` marker: architectural invariants, query counts, documentation links, this rule registry).
- **Security Scan:** Bandit (high severity) and a secret scan of new commits (`.gitleaks.toml`).

A pre-commit hook runs Ruff (check + format) on staged backend files. There is no mypy run and no general backend–frontend drift detector.

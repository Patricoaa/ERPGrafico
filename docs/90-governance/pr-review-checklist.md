---
layer: 90-governance
doc: pr-review-checklist
status: active
owner: core-team
last_review: 2026-12-08
---

# PR Review Checklist

Reviewer pastes or ticks before approving. Author self-reviews first.

## Scope

- [ ] PR does one thing. No bundled refactor + feature + bugfix.
- [ ] Title follows Conventional Commits (`feat:`, `fix:`, `refactor:`, `docs:`, `chore:`).
- [ ] Description links the playbook used and any ADR.

## Types and contracts

- [ ] Zero `any` (see [`zero-any-policy.md`](zero-any-policy.md)).
- [ ] Zod schemas match backend serializers.
- [ ] No contract (`docs/20-contracts/*`) changed without ADR.
- [ ] API docs updated if endpoint added/changed.

## Architecture

- [ ] Feature boundaries respected (no deep cross-feature imports).
- [ ] `@/lib/api` not imported in components.
- [ ] Views ≤20 lines per action; logic in services.
- [ ] Multi-table writes wrapped in `transaction.atomic()`.

## Visual / UI

- [ ] Semantic tokens only (no `bg-red-500` etc).
- [ ] 4pt grid respected.
- [ ] `h-10` minimum interactive height.
- [ ] `StatusBadge` only for statuses.
- [ ] Three states handled (loading / empty / error).

## Loading states (skeletons)

- [ ] One region, one silhouette (ADR-0247): only the component that knows the final shape draws the loading state. `loading.tsx` and layouts use `RouteLoading` (neutral) — no skeletons. A test enforces it.
- [ ] `page.tsx` is static unless it really needs the request: `?modal=` is read on the client (`useCreatePanelRoute`). The main content of a route is a normal import, not `lazy`/`dynamic`.
- [ ] A failed first load shows the error with a retry, never "no data".
- [ ] `Collection.View` owns the data body of a collection (ADR-0209). A `Suspense` fallback for a drawer/panel in a `ClientView` is `null`, never `LoadingFallback`.
- [ ] Refetch / filter / pagination keeps the data on screen (`isRefetching`, `placeholderData`). `SkeletonShell` is for the first load: its `isLoading` never turns true again while the user works.
- [ ] No direct import of `@/components/ui/skeleton` in `features/**` or `app/**` (ESLint enforces this).
- [ ] New feature skeleton added as `Component.Skeleton` static property co-located in the same file.
- [ ] Every skeleton container has `role="status"` + `aria-label` (provided automatically by the shared wrappers).

## Tests

- [ ] New code covered at thresholds in [`testing.md`](../40-quality/testing.md).
- [ ] Happy path + permission denied + validation error tests for new endpoints.
- [ ] Hook tests assert query key + invalidation.
- [ ] No skipped / disabled tests without linked issue.

## Security

- [ ] Default permission class on new viewsets; any departure declared in `PERMISSION_EXCEPTIONS` (ADR-0189).
- [ ] No secrets in code or logs.
- [ ] File uploads validated (size + MIME + content).
- [ ] PII not logged.

## Observability

- [ ] INFO log on new business event.
- [ ] Error path reaches Sentry.
- [ ] New KPI surfaced via the existing audit-log / DB aggregation — no Prometheus-style metrics stack on the PYME single-node deployment (see [`40-quality/observability.md`](../40-quality/observability.md)).

## Performance & N+1 (Backend)

Ver contrato completo: [zero-n-plus-one-policy.md](zero-n-plus-one-policy.md)

- [ ] El número de queries del listado no crece con las filas, tampoco por propiedades del modelo ni cadenas sobre managers; ningún `serializers.py` ejecuta queries ORM.
- [ ] El selector del endpoint precarga lo que el serializer lee y nada más; las escrituras no usan sus valores calculados.
- [ ] La creación de grafos de objetos (cabecera + líneas + relaciones) está en `services.py` con `@transaction.atomic`, no en `Serializer.create()`.
- [ ] Un test con marca `ci_gate` compara 1 fila contra N con relaciones pobladas, y ningún serializer anidado se instancia por fila.
- [ ] Respuestas nuevas con usuarios o documentos embebidos declaran sus campos, sin reutilizar un serializer completo por defecto.
- [ ] Indexes on new filter/sort fields.
- [ ] Bundle delta <target; dynamic import if heavy.
- [ ] Nothing >300ms sync in request path.

## Migrations

- [ ] One migration per change.
- [ ] Reversible (or documented as forward-only).
- [ ] No edit to applied migrations.
- [ ] 2-phase plan if dropping used column.

## Docs

- [ ] Playbook updated if process changed.
- [ ] Contract docs updated if API / component / hook changed.
- [ ] `last_review` bumped on any doc edited.

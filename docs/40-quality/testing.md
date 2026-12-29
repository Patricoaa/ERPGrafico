---
layer: 40-quality
doc: testing
status: active
owner: qa-team
last_review: 2026-11-30
---

# Testing

## Pyramid

```
          ┌──────────┐
          │   E2E    │  ~5%  — Playwright, happy paths only
          ├──────────┤
          │ Integr.  │ ~20%  — DRF APIClient, real DB
          ├──────────┤
          │   Unit   │ ~75%  — Vitest / pytest
          └──────────┘
```

Invert at your peril — full-stack tests are slow and flaky.

## Frontend

### Stack
- **Vitest** runner.
- **React Testing Library** for components.
- **MSW** (Mock Service Worker) for network.

### Layout
Co-locate tests next to source: `SaleOrderList.test.tsx` beside `SaleOrderList.tsx`.

### What to test

| Layer | Tests |
|-------|-------|
| Zod schema | Valid + invalid inputs, edge values |
| Hook | Query key, cache invalidation, mutation call shape (MSW) |
| Component | Render states (loading/empty/error/data), interactions, a11y |
| Form | Submit valid → calls mutation; submit invalid → shows errors |

### What NOT to test

- Tailwind class strings (brittle, low value).
- Internals of Shadcn / TanStack (their job, not ours).
- Implementation details (test via public API, not via spying internals).

### Example

```ts
import { render, screen } from '@testing-library/react'
import { SaleOrderList } from './SaleOrderList'

it('shows empty state when no orders', () => {
  render(<SaleOrderList orders={[]} isLoading={false} />)
  expect(screen.getByText(/sin órdenes/i)).toBeInTheDocument()
})
```

### Coverage thresholds

- Global: objetivo de 70% lines, 60% branches. El mínimo que hace cumplir el CI es el real (50% lines, 40% branches, `vitest.config.ts`) y solo debe subir.
- Shared components: 90% lines.
- Hooks: 85% lines.
- Enforced in CI.

## Backend

### Stack
- **pytest** + `pytest-django`.
- **factory_boy** for fixtures.
- **APIClient** from DRF.

### Layout
`apps/[app]/tests/test_[concern].py` — one file per layer.

### What to test

| File | Tests |
|------|-------|
| `test_models.py` | Model invariants, constraints, signals |
| `test_services.py` | Business rules, transactions, atomicity |
| `test_selectors.py` | Selector query optimization, N+1 prevention |
| `test_views.py` | HTTP contract: status codes, auth, permission, validation |
| `test_tasks.py` | Idempotency, retry behavior |
| `test_permissions.py` | Role matrix |

### Gate de CI (`ci_gate`) y cuarentena

La marca `ci_gate` reúne los tests de invariantes y de conteo de queries (ADR-0118). Bloquean el CI y **no admiten tests en rojo**. En CI corren dentro de la suite completa, sin paso propio; en local, `pytest -m ci_gate` los ejecuta solos.

Desde el 2026-11-24 la **suite completa también bloquea** el CI (Postgres, como producción). La lista de fallos conocidos llegó a 0.

**Optimización de tiempo de PR (2026-11-30):** en PRs el suite bloqueante corre `pytest -m "not migration_test"` sin instrumentación de cobertura (`--cov`) para reducir tiempo de pared. En push a `master/main` corre el suite completo con `--cov=. --cov-report=xml`. Los tests `migration_test` (migraciones reales con `MigrationExecutor`, lentos) también corren en PRs cuando el diff toca `migrations/`, `models.py` o `pytest.ini`. Esto reduce costo en el camino común de PR sin perder cobertura de esquema ni cobertura de código en master.

**Frontend (2026-12-05, #483):** en PRs los tests corren sin cobertura; el mínimo se exige en el push a `master`, así que una baja se ve después de integrar.

**En paralelo (2026-12-05, #483):** en CI la suite corre con `pytest-xdist` (`-n auto`): un proceso por núcleo, cada uno con su base de prueba. En `master` los `migration_test` van en un job aparte, también con `-n auto` y sin cobertura: cada uno reescribe el esquema de su base, y cada proceso tiene la suya. En local sigue en serie. Un test que solo falla en paralelo comparte estado con otro: se corrige o se saca a la corrida en serie, no se reintenta.

Causas históricas de la lista de fallos conocidos (llegó a 0):

| Síntoma | Causa | Arreglo |
|---|---|---|
| POS «No hay cuenta contable configurada», `dte_settings` y `search_postgres` (solo Postgres, según el orden) | El singleton `AccountingSettings` se escribía por `pk=1` y se leía con `first()`: con secuencias de Postgres quedaban dos filas | `core.cache.load_singleton` para lectores y escritores |
| `test_terminal_sync_tasks` (errores en el teardown) | `monkeypatch.setattr` sobre `celery_app.conf` no se puede deshacer si la clave no existía | `monkeypatch.setitem` |
| `fiscal_match` boletas / estados | El tipo DTE descartaba al único candidato TUU | El tipo desempata, no filtra |
| `test_credit_history_bounded_queries` | N+1 en `ContactSelector.get_credit_history` | Precarga de `SaleOrderSelector.get_read_queryset` + `preload_invoices` |
| `test_p26_stock_context` | La precarga de fabricables no usaba el predicado del selector | Mismo predicado |
| `test_search_postgres` (solo con `DEBUG=False`, como en CI y producción) | `UniversalRegistry` conectaba sus señales de indexado como closures con referencia débil: se recolectaban y el índice dejaba de actualizarse | `weak=False`; tras desplegar, `manage.py rebuild_search_index` |
| `test_pos_consumer_authz` (según el orden) | Channels cierra conexiones viejas de BD al desconectar el WebSocket | `pytestmark = pytest.mark.django_db` |
| `test_workflow_config_permissions`, `test_aging` | Tests desalineados con ADR-0116 y con las fechas locales | Tests actualizados |

Un test que falle ahora se arregla en el mismo PR. Si de verdad necesita cuarentena, se marca con `@pytest.mark.xfail(strict=True, reason="<issue>")` y se registra aquí con su síntoma.

### Integridad de asientos (G59, G60, ADR-0177)

- Al terminar cada test, `core/tests/ledger_guard.py` revisa los asientos que quedaron: debe igual a haber, dos apuntes o más, sin negativos y sin apunte con ambos. Solo ve lo que el test ejercita.
- Un test que necesita un asiento inválido a propósito lleva `@pytest.mark.invalid_ledger("motivo")`.
- Los apuntes de un asiento publicado no se modifican (G62): crea el asiento en borrador, agrega los apuntes y publica (`accounting/tests/entries.py`).
- No hay lista de excepciones por test (se retiró al cerrar #486): la marca anterior es la única vía.
- `core/tests/data/posting_paths.txt` lista los caminos que publican fuera de `post_entry`. **Solo disminuye:** al corregir una entrada, bórrala.
- En una base real, `python manage.py audit_document_integrity` informa las mismas reglas y las de totales de documentos emitidos (`core/document_integrity.py`, ADR-0202), las del stock (`inventory/integrity.py`) y avisa de cartolas que no cuadran (`treasury/integrity.py`, ADR-0203); no bloquea nada por sí solo.

### Fixtures — factory_boy

```python
class SaleOrderFactory(DjangoModelFactory):
    class Meta:
        model = SaleOrder
    customer = SubFactory(CustomerFactory)
    status = 'draft'
```

### Example

```python
@pytest.mark.django_db
def test_cannot_transition_from_closed(order):
    order.status = 'closed'
    order.save()
    with pytest.raises(InvalidTransition):
        sale_order_service.transition(order, to='confirmed')
```

### Coverage thresholds

- Global: 80% lines.
- Services: 95% lines.
- Services (query functions): 90% lines.

## Integration

- Full request cycle via DRF `APIClient`.
- Real Postgres (test DB), real Celery (eager mode).
- MinIO mocked (`moto` or local MinIO container).

## E2E

- Playwright, nightly smoke only (`frontend/e2e/critical-screens.spec.ts`): login, sales, purchasing, POS, closings and
  search open and receive their data from the real backend. They create no data.
- Business rules, per-entity navigation and deep links belong in Vitest or pytest, not here.
- Wait for the screen's API response (`apiOk` in `frontend/e2e/fixtures.ts`), never `networkidle`, and never `test.skip`
  when an element is missing: that hides the regression.
- Runs nightly, NOT per PR. Manual run: `gh workflow run e2e-nightly.yml --ref <branch>`.

## Contract tests

- Zod schemas parse example payloads from OpenAPI spec.
- Guards against backend/frontend drift.
- Runs in CI on both backend and frontend change.

## Mutation testing (optional, quarterly)

- `mutmut` (backend) / `stryker` (frontend).
- Target: services / business logic.
- Goal: surface tests that assert nothing.

## Flakiness policy

- A flaky test is a bug. Do not `@pytest.mark.flaky` as fix.
- Isolate and fix root cause (timing, shared state, network).
- Quarantine-then-fix, never quarantine-then-forget (SLA: 1 week).

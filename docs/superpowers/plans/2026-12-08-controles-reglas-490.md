# Controles para reglas sin verificar (#490) — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cerrar la escritura genérica de sesiones de caja y dar control automático a G40, G43, G31, G11 y G47, con los documentos al día.

**Architecture:** Dos PR sin apilar. Entrega 1 (rama `fix/pos-session-permissions-490`): tareas 1–2. Entrega 2 (rama nueva desde `master` ya con la 1 mergeada): tareas 3–6. Los controles son tests de pytest/vitest y reglas de ESLint que el CI ya ejecuta.

**Tech Stack:** Django 5 + DRF, pytest, ESLint (reglas propias), vitest.

**Spec:** `docs/superpowers/specs/2026-12-08-controles-reglas-490-design.md`

## Global Constraints

- Trabajar en un `git worktree`; verificar la rama antes de cada commit. No usar `git stash`.
- Backend local (desde `backend/`): `DEBUG=1 CACHE_BACKEND=locmem CHANNEL_BACKEND=locmem <repo>/backend/venv/bin/python -m pytest`.
- Frontend: Node 24 (nvm); `npm run type-check`, `npm run lint` (0 advertencias).
- Cambios a `GOVERNANCE.md` o invariantes llevan ADR (I12); las líneas I* de `AGENTS.md` son copia literal.
- Todo documento tocado actualiza `last_review`.
- El repositorio es público: PR e issues sin pasos para explotar nada.
- No bloquear por deuda heredada: las listas de pendientes solo se achican.
- Commits terminan en `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

- El punto de venta sigue operando: abrir, unirse, identificar operador, mover efectivo, cerrar y consultar (tarea 1).
- Una vista que hereda `get_permissions` de una clase base o mixin propio también se detecta (tarea 2).
- Una acción con `permission_classes=[]` en varias líneas se detecta (tarea 2).
- Importar `api` por nombre o junto a un nombre permitido desde una carpeta prohibida sigue fallando (tarea 4).
- Un helper en minúscula o un hook que termine en `FormDrawer` no se marca como componente (tarea 5).

---

## Entrega 1

### Task 1: Sesiones de caja sin escritura genérica

**Files:**
- Modify: `backend/treasury/views.py` (`class POSSessionViewSet`, ~línea 955)
- Test: `backend/treasury/tests/test_pos_sessions.py`

**Interfaces:**
- Produces: `POSSessionViewSet(viewsets.ReadOnlyModelViewSet)`; acciones y `get_permissions` sin cambios.

- [ ] **Step 1: Test que falla**

```python
@pytest.mark.django_db
@pytest.mark.parametrize("method,detail", [("post", False), ("put", True), ("patch", True), ("delete", True)])
def test_pos_session_has_no_generic_writes(open_session, method, detail):
    from rest_framework.test import APIClient

    client = APIClient()
    client.force_authenticate(user=User.objects.create_superuser(username="root_w", password="x"))
    url = "/api/treasury/pos-sessions/" + (f"{open_session.id}/" if detail else "")
    before = POSSession.objects.values().get(pk=open_session.pk)

    response = getattr(client, method)(url, {"opening_balance": "999999"}, format="json")

    assert response.status_code == 405
    assert POSSession.objects.values().get(pk=open_session.pk) == before
    assert POSSession.objects.count() == 1
```

Superusuario a propósito: prueba que la operación no existe, no que falte un permiso.

- [ ] **Step 2:** `pytest treasury/tests/test_pos_sessions.py -k generic_writes -q` → 4 fallan (201/200/204 o 400 en vez de 405).
- [ ] **Step 3:** Cambiar la clase base a `viewsets.ReadOnlyModelViewSet`.
- [ ] **Step 4:** `pytest treasury sales core -q -k "pos or permission or rbac"` → pasa. Luego `rg -n "pos-sessions" frontend -g '!node_modules'` → solo `GET` y acciones `POST` propias.
- [ ] **Step 5:** Commit `fix(treasury): las sesiones de caja no admiten escritura genérica`.

### Task 2: Control de excepciones de permisos (G40)

**Files:**
- Modify: `backend/core/tests/test_rbac_action_coverage.py`
- Create: `docs/10-architecture/adr/0189-permisos-por-excepcion-declarada.md` (+ fila en `adr/README.md`)
- Modify: `docs/90-governance/GOVERNANCE.md` (G40), `docs/90-governance/pr-review-checklist.md`

**Interfaces:**
- Produces: `PERMISSION_EXCEPTIONS: dict[str, str]` (clave `modulo.Clase` o `modulo.Clase.accion`, valor = motivo, no vacío). Reemplaza a `AUTHENTICATED_ONLY_VIEWS` (revisar importadores con `rg AUTHENTICATED_ONLY_VIEWS backend`).

Una vista **se aparta** del permiso estándar si: (a) algún `permission_classes` efectivo no incluye una subclase de `StandardizedModelPermissions` ni una clase con `required_perms`; o (b) alguna clase de su MRO fuera de `rest_framework` define `get_permissions`. Una acción se aparta si `action.kwargs` contiene `permission_classes` sin ninguna de las dos.

- [ ] **Step 1: Tests que fallan** (con el dict vacío):

```python
def test_permission_departures_are_declared():
    assert _departures() - PERMISSION_EXCEPTIONS.keys() == set()

def test_permission_exceptions_are_not_stale_and_have_a_reason():
    assert PERMISSION_EXCEPTIONS.keys() - _departures() == set()
    assert all(reason.strip() for reason in PERMISSION_EXCEPTIONS.values())
```

Más un test del detector con tres clases de prueba: `get_permissions` heredado de un mixin propio, `permission_classes=[IsAuthenticated]` y una estándar (las dos primeras se apartan; la tercera no). El detector es `_departs(cls) -> bool`.

- [ ] **Step 2:** Correr → falla listando ~35 vistas y ~4 acciones.
- [ ] **Step 3:** Implementar `_departs` y `_departures() -> set[str]`.
- [ ] **Step 4:** Leer cada entrada (la clase, su `get_permissions` y sus escrituras) antes de anotar el motivo. **Si alguna deja escribir a cualquier usuario autenticado, o sin sesión, sin otra protección: parar e informar al usuario.** `POSSessionViewSet` se anota citando #575 y #576.
- [ ] **Step 5:** `pytest core/tests/test_rbac_action_coverage.py core/tests/test_permission_references.py core/tests/test_business_action_permissions.py -q` → pasa.
- [ ] **Step 6:** ADR-0189 (las dos decisiones: caja de solo lectura, con su ruptura de API sin periodo paralelo porque ningún cliente la usa; y la lista de excepciones). G40 → `verificada` con el archivo de test. En la checklist, «8pt grid» → «4pt grid».
- [ ] **Step 7:** `pytest -m ci_gate -q` → pasa. Commit `test(core): toda excepción al permiso estándar se declara`.
- [ ] **Step 8:** Suite completa de backend en segundo plano y `ruff check .` sin hallazgos nuevos. Push y PR (`Refs #490`) solo con el visto bueno del usuario.

---

## Entrega 2

### Task 3: Cobertura de consultas por listado (G43)

**Files:**
- Create: `backend/core/tests/test_list_query_coverage.py` (marca `ci_gate`)
- Modify: `docs/90-governance/zero-n-plus-one-policy.md`

**Interfaces:**
- Consumes: `_viewset_classes()` de `core/tests/test_rbac_action_coverage.py`.
- Produces: `COVERED: dict[str, str]` (vista → test relativo a `backend/`), `PENDING: frozenset[str]`, `MAX_PENDING: int`. Vista con listado = `hasattr(cls, "list") and hasattr(cls, "get_extra_actions")`.

- [ ] **Step 1: Tests que fallan**

```python
def test_every_list_view_is_covered_or_pending():
    assert _list_views() == COVERED.keys() | PENDING
    assert not COVERED.keys() & PENDING

def test_pending_only_shrinks():
    assert len(PENDING) == MAX_PENDING

def test_covered_points_to_a_ci_gate_test():
    for view, path in COVERED.items():
        assert "ci_gate" in (BACKEND / path).read_text(), view
```

- [ ] **Step 2:** Correr → falla con ~83 vistas sin clasificar.
- [ ] **Step 3:** Clasificar. `COVERED` exige leer el test: debe comparar el conteo con 1 fila y con N en **el listado** de esa vista. Un máximo absoluto (`test_zero_n_plus_one.py`) o un test de `groups/`/`facets/` no cuenta. Ante la duda, `PENDING`. `MAX_PENDING = len(PENDING)`.
- [ ] **Step 4:** Correr → pasa.
- [ ] **Step 5:** Política N+1: en «Enforcement mecánico» quitar que el CI está deshabilitado y describir el control y sus límites (no obliga al listado modificado; no juzga si la prueba puebla relaciones).
- [ ] **Step 6:** Commit `test(core): cada listado declara su prueba de consultas o queda pendiente`.

### Task 4: `@/lib/api` en todo el frontend (G31)

**Files:**
- Modify: `frontend/eslint-rules/fsd-no-api-in-component.mjs`, `frontend/eslint.config.mjs` (bloques `fsd` y el `no-restricted-imports` de `components/**`, que queda redundante)
- Test: `frontend/lib/__tests__/lint-heuristics.rule.test.ts`

**Interfaces:**
- Produces: la misma regla `fsd/no-api-in-component`, severidad `error`, sobre todo `**/*.{ts,tsx}`, ignorando tests.

Permitido: `features/**/api.ts`, `features/**/api/**`, `features/**/hooks/**`, `hooks/**`, `lib/**`; y en cualquier archivo, un import cuyos especificadores sean todos `AUTH_*_EVENT`.

- [ ] **Step 1: Test que falla.** Falla en: `features/x/components/A.tsx`, `app/(dashboard)/x/page.tsx`, `contexts/C.tsx`, y con `import api, { AUTH_FORBIDDEN_EVENT } from "@/lib/api"` o `import { api } from "@/lib/api"` en `contexts/`. No falla en: `features/treasury/checks/api.ts`, `features/x/api/xApi.ts`, `features/x/hooks/useX.ts`, `hooks/useY.ts`, `lib/bounded-list.ts`, ni `import { AUTH_FORBIDDEN_EVENT }` en `contexts/AuthContext.tsx`.
- [ ] **Step 2:** `npm run test -- lib/__tests__/lint-heuristics` → falla.
- [ ] **Step 3:** La regla decide por `context.filename` y los especificadores; ajustar la config.
- [ ] **Step 4:** Test y `npm run lint` pasan. Una violación real nueva se mueve a un hook, no se silencia.
- [ ] **Step 5:** Commit `chore(lint): @/lib/api solo desde la capa de datos`.

### Task 5: Prohibir `FormModal` / `FormDrawer` (G11)

**Files:**
- Modify: `frontend/eslint-rules/component-naming-suffix.mjs`
- Rename: `features/treasury/components/PaymentFormDrawer.tsx` → `PaymentEditDrawer.tsx`; `features/accounting/components/JournalEntryFormDrawer.tsx` → `JournalEntryEditDrawer.tsx` (componentes, `Props`, barrels, consumidores y mocks de tests)
- Test: `frontend/lib/__tests__/component-naming-suffix.rule.test.ts`

- [ ] **Step 1: Test que falla**

```ts
it("rejects the FormModal and FormDrawer suffixes", () => {
    for (const name of ["PartnerFormModal", "PartnerFormDrawer"]) {
        expect(lint(`export function ${name}() { return null }`, `features/x/components/${name}.tsx`)).toHaveLength(1)
    }
    expect(lint("export function usePartnerFormDrawer() { return null }")).toEqual([])
})
```

- [ ] **Step 2:** Correr → falla.
- [ ] **Step 3:** Comprobar el sufijo prohibido **antes** de la salida temprana por sufijo permitido del nombre de archivo, con mensaje propio; vale también en `components/forms/`.
- [ ] **Step 4:** Renombrar con `git mv`. `rg "FormDrawer|FormModal" frontend/features` no deja componentes. `npm run lint`, `npm run type-check` y `npm run test -- features/treasury features/accounting` pasan.
- [ ] **Step 5:** Commit `refactor(ui): quita el sufijo FormDrawer y lo prohíbe`.

### Task 6: Fechas sin zona (G47) y cierre documental

**Files:**
- Modify: `backend/pytest.ini`, `docs/90-governance/GOVERNANCE.md`, `AGENTS.md`
- Create: `docs/10-architecture/adr/0190-controles-g11-g31-g43-g47.md` (+ fila en `adr/README.md`)

- [ ] **Step 1:** Añadir a `pytest.ini`:

```ini
filterwarnings =
    error:DateTimeField .* received a naive datetime:RuntimeWarning
```

- [ ] **Step 2:** Test de que el filtro está activo, en `backend/core/tests/test_architectural_invariants.py`: guardar un `DateTimeField` con `datetime(2026, 1, 1)` dentro de `pytest.raises(RuntimeWarning)`.
- [ ] **Step 3:** Suite completa (`-m "not migration_test"`, en segundo plano) y `-m migration_test`. Corregir con `timezone.make_aware`. Si fallan más de 30 tests o la causa está en código de producción con efecto en fechas contables, parar e informar.
- [ ] **Step 4:** ADR-0190. `GOVERNANCE.md`: G11, G31, G43, G47 → `verificada` con sus archivos; texto de G31: «`@/lib/api` is importable only from the data layer: `features/**/api.ts`, `features/**/api/*`, `features/**/hooks/*`, `/hooks/*` and `lib/*`. Importing only its `AUTH_*_EVENT` names is allowed anywhere.» Copiar I4 literal en `AGENTS.md`; actualizar «What CI enforces today» si cambia.
- [ ] **Step 5:** `pytest -m ci_gate -q` (incluye registro de reglas y tamaño de `AGENTS.md`), `npm run lint`, `npm run type-check` pasan.
- [ ] **Step 6:** Commit `docs(governance): G11, G31, G43 y G47 quedan verificadas`. Push y PR (`Closes #490`) solo con el visto bueno del usuario.

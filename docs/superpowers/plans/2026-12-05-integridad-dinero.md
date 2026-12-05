# Integridad de dinero (detectar y congelar) — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Que un asiento contable mal formado o un camino nuevo de publicación hagan fallar el CI.

**Architecture:** Un test estático congela quién publica asientos; un módulo de reglas se reutiliza desde el
comando de auditoría y desde un gancho al final de cada test.

**Tech Stack:** Django 5, pytest, pytest-django, `ast`.

**Spec:** `docs/superpowers/specs/2026-12-05-integridad-dinero-design.md`

## Global Constraints

- No cambia el comportamiento del producto: ni servicios ni restricciones de base.
- La deuda actual no bloquea: líneas base que solo pueden disminuir.
- La suite no tarda más de un 5 % adicional.
- La auditoría es de solo lectura.
- Un PR por tarea, sobre `master` ya integrado. No se mergea sin que el usuario lo pida.

## Review Focus

- Publicación con el estado en una variable o con `bulk_update`: el detector estático no la ve; se declara.
- Test que termina con la transacción rota: el gancho no debe tapar el error original.
- Base sin la tabla de asientos o test sin base de datos: el gancho no hace nada.
- Asientos creados en `setUpTestData`: se comparten entre tests; el fallo debe nombrar el asiento.
- Asientos en estado cerrado (período cerrado): también son publicados y las reglas los incluyen.

---

### Task 1: Congelar los caminos de publicación (PR 1)

**Files:**
- Create: `backend/core/tests/test_posting_paths_frozen.py`
- Create: `backend/core/tests/data/posting_paths.txt`

**Interfaces:**
- Produces: `posting_functions(source: str) -> set[str]` (nombres calificados de las funciones que dejan un
  `JournalEntry` publicado); línea base `ruta::Clase.funcion`.

- [ ] **Step 1: Escribir los tests del detector** con fuentes de ejemplo: asignación del enum, asignación del
  literal `"POSTED"` a una variable de asiento, `create(status=...)` con enum y con literal, diccionario
  `"status"`, `.update(status=...)`; y los que no deben marcarse: `filter`, `Q`, comparación, estado `POSTED`
  de otro modelo (`Invoice`, `Payroll`, movimiento).
- [ ] **Step 2:** `pytest core/tests/test_posting_paths_frozen.py` → falla porque `posting_functions` no existe.
- [ ] **Step 3: Implementar `posting_functions`** con `ast`, en el mismo archivo.
- [ ] **Step 4:** los tests del detector pasan.
- [ ] **Step 5: Test de trinquete** (`ci_gate`): recorre `backend/` sin tests, migraciones ni `venv`; excluye
  `accounting/services.py::JournalEntryService.post_entry`; falla si hay caminos nuevos o entradas sobrantes.
  Con la línea base vacía debe fallar enumerándolos.
- [ ] **Step 6:** revisar a mano la lista contra el código, guardarla como línea base → pasa.
- [ ] **Step 7:** añadir una función de prueba que publique, comprobar que falla, quitarla.
- [ ] **Step 8:** `pytest -m ci_gate` y `ruff check` → pasan. Commit.

### Task 2: Reglas y auditoría (PR 2)

**Files:**
- Create: `backend/accounting/integrity.py`, `backend/accounting/tests/test_integrity.py`
- Modify: `backend/core/management/commands/audit_document_integrity.py`

**Interfaces:**
- Produces: `posted_entry_violations(entries: QuerySet | None = None) -> list[Violation]`, con
  `Violation(entry_id: int, rule: str, detail: str)`; reglas `R1`–`R4` del spec; estados `POSTED` y `CLOSED`.

- [ ] **Step 1:** tests: un asiento válido no da violaciones; uno por regla da exactamente la suya; borradores
  y anulados se ignoran; las consultas no crecen con el número de asientos (`django_assert_num_queries`).
- [ ] **Step 2:** fallan. **Step 3:** implementar con agregaciones. **Step 4:** pasan.
- [ ] **Step 5:** test del comando: con un asiento descuadrado, `--strict` termina con `CommandError`.
- [ ] **Step 6:** añadir la sección contable al comando; pasa. Commit.

### Task 3: Detección en la suite (PR 3)

**Files:**
- Modify: `backend/conftest.py`, `backend/pytest.ini` (marca `invalid_ledger(reason)`)
- Create: `backend/core/tests/ledger_guard.py`, `backend/core/tests/test_ledger_guard.py`,
  `backend/core/tests/data/ledger_violations.txt`

**Interfaces:**
- Consumes: `posted_entry_violations`.

- [ ] **Step 1: Prueba de concepto del gancho:** envolver `django.test.TestCase._fixture_teardown` (se espera
  que cubra pytest-django y clases `TestCase`) y comprobarlo con un test de cada estilo.
- [ ] **Step 2:** modo informe por variable de entorno; correr la suite completa y medir duración.
- [ ] **Step 3: PARADA.** Entregar al usuario las violaciones clasificadas en «error del producto» y «dato de
  prueba». No activar el bloqueo sin su respuesta.
- [ ] **Step 4:** activar el bloqueo con la línea base; test que comprueba que un asiento descuadrado hace
  fallar y que la marca sin motivo no se acepta.
- [ ] **Step 5:** suite completa; issues por cada error real. Commit.

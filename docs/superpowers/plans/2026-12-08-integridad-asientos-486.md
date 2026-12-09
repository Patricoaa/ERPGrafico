# Integridad de asientos (#486) — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans.

**Goal:** vaciar la lista de #486, frenar los comandos destructivos y hacer que el producto cumpla G60.

**Architecture:** cuatro PR desde master, sin apilar. El 4 espera a que se mergeen el 2 y el 3.

**Tech Stack:** Django 6 local / DRF, pytest.

**Spec:** `docs/superpowers/specs/2026-12-08-integridad-asientos-486-design.md`

## Global Constraints

- Pruebas: desde `backend/`, `DEBUG=1 CACHE_BACKEND=locmem CHANNEL_BACKEND=locmem <venv>/bin/python -m pytest`.
- No subir límites de consultas sin justificarlo ni usar `invalid_ledger` para que algo pase.
- Cada PR: suite afectada, `ruff check`, CI en verde. El merge lo hace el usuario.

## Review Focus

- El workflow E2E carga datos con `DEBUG=1`: debe seguir funcionando (PR 2).
- `--purge` con entrada cerrada (sin terminal) debe fallar sin borrar nada (PR 2).
- Cargar datos sin `--purge` dos veces no debe fallar ni duplicar asientos (PR 3).
- Anular y reversar un asiento publicado deben seguir funcionando con el bloqueo (PR 4).
- Modificar una línea moviéndola desde un publicado a un borrador debe rechazarse (PR 4).

---

## PR 1 — `test/486-vaciar-lista-asientos` (Closes #486)

### Task 1: datos de prueba válidos

**Files:** crear `backend/accounting/tests/entries.py`; modificar los 5 archivos de tests de la spec.

**Produces:** `post_balanced(entry: JournalEntry, amount: Decimal = Decimal("1000")) -> JournalEntry`:
agrega a un borrador dos apuntes cuadrados en cuentas propias y lo publica con `post_entry`.

- [ ] Vaciar `ledger_violations.txt` y correr los 5 archivos: fallan 9.
- [ ] Usar `post_balanced` en 4 archivos; en `test_p19_selectors.py` agregar la contrapartida.
- [ ] Correr los 5 archivos: pasan. Commit.

### Task 2: retirar el mecanismo de la lista

**Files:** `core/tests/ledger_guard.py`, `core/tests/test_ledger_guard.py`, borrar
`core/tests/data/ledger_violations.txt`, `docs/40-quality/testing.md`, ADR-0177.

- [ ] Quitar `BASELINE`, `read_baseline`, `_listed`, `LEDGER_GUARD_BASELINE` y las tres pruebas de la lista.
- [ ] `pytest core/tests/test_ledger_guard.py core/tests/test_docs_links.py core/tests/test_rules_registry.py`. Commit.

## PR 2 — `fix/frenos-comandos-datos`

### Task 3: frenos de `setup_demo_data`

**Files:** `core/management/commands/setup_demo_data.py`, crear `core/tests/test_demo_data_guards.py`,
borrar `core/management/commands/purge_data.py`, ajustar `inventory/tests/test_pricing_consumers.py`.

**Produces:** argumento `--no-input`; `Command._confirm_purge(no_input: bool) -> None` lanza `CommandError`.

- [ ] Tests (con `_purge_data` sustituido; ninguno trunca): sin `DEBUG` falla con y sin `--purge`;
  nombre equivocado falla; entrada cerrada falla; `--no-input` sin `ALLOW_PURGE_WITHOUT_CONFIRM=1`
  falla; nombre correcto y `--no-input` con variable llegan a purgar.
- [ ] Verlos fallar, implementar, verlos pasar.
- [ ] Documentar en `docs/30-playbooks/remote-dev-server.md`; cambiar la primera línea del archivo.
- [ ] Comprobar `settings.DEBUG` en el servidor de desarrollo (Mutagen conectado). Commit.

## PR 3 — `fix/publicacion-estricta-asientos`

### Task 4: `post_entry` exige dos apuntes

**Files:** `accounting/services.py`, crear `accounting/tests/test_post_entry_rules.py`.

- [ ] Test: un borrador con un apunte 0/0 lanza `ValidationError` y sigue en `DRAFT`; con cero, igual.
- [ ] Mensaje: «El asiento debe tener al menos dos apuntes.» Commit.

### Task 5: la carga publica por `post_entry`

**Files:** `setup_demo_data.py`, `core/tests/data/posting_paths.txt`.

- [ ] Quitar las dos entradas de la lista: `test_posting_paths_frozen.py` falla.
- [ ] `_create_opening_balance` y `_add_initial_stock`: borrador, apuntes, `post_entry`; sin apuntes no
  queda asiento (`JournalEntryService.discard`).
- [ ] Pasan `test_posting_paths_frozen.py` y `test_setup_demo_data_creates_bases`; un test comprueba
  que una segunda carga no falla ni duplica asientos. Commit.

## PR 4 — `feat/apuntes-publicados-inmutables` (después de mergear 2 y 3)

### Task 6: señales, tests adaptados, regla y ADR

**Files:** crear `accounting/immutability.py` (registrado en `accounting/apps.py`) y
`accounting/tests/test_posted_items_immutable.py`; adaptar los tests que agregan apuntes a publicados;
`docs/90-governance/GOVERNANCE.md`, ADR nuevo, `accounting/balances.py` (docstring).

**Produces:** receptores `pre_save` y `pre_delete` de `JournalItem` que lanzan `ValidationError`
«El asiento ya está publicado: sus apuntes no cambian. Anúlelo o reviértalo.»

- [ ] Tests: crear, modificar, borrar (uno y masivo), mover a otro asiento y `discard` de un publicado
  se rechazan; en `DRAFT` se permiten; `void` y `reverse_entry` siguen funcionando.
- [ ] Revisar a mano cada escritura de `JournalItem` del producto.
- [ ] Suite completa; adaptar datos de prueba sin cambiar saldos de referencia. Commit.

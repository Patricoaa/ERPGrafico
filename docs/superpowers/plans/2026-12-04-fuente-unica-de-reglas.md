# Fuente única de reglas — plan de implementación

> **Ejecutado** el 2026-12-05: PRs #471, #472, #473 y el de la tarea 4. La comparación del grafo usó cinco tareas elegidas por Claude a pedido del usuario. Sin probar: OpenCode y Antigravity. Sin revisión independiente de las ramas.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** cada regla escrita una vez, con estado y control, y una entrada común para todos los agentes.

**Architecture:** `GOVERNANCE.md` pasa a tablas que un test `ci_gate` interpreta. `AGENTS.md` es la entrada común y `CLAUDE.md` la importa. La historia se excluye de las búsquedas sin moverla.

**Tech Stack:** Markdown, pytest, `.ignore` (ripgrep), `.graphifyignore`.

**Spec:** [diseño](../specs/2026-12-04-fuente-unica-de-reglas-design.md). Insumo: [inventario](../../50-audit/2026-12-04-inventario-reglas.md).

## Global Constraints

- Los números actuales de reglas e invariantes se conservan y no se reutilizan.
- Estados válidos: `verificada`, `sin-verificar`.
- Los tests nuevos son `ci_gate`, tardan pocos segundos y no agregan dependencias.
- La deuda heredada no bloquea.
- Entrada (`AGENTS.md` + `CLAUDE.md`): máximo 20.000 bytes.
- No se crean ni endurecen controles de código.
- Un PR por tarea, cada uno sobre `master` ya mergeado.

## Review Focus

1. Una fila de tabla con `|` dentro del texto de la regla: el parser debe fallar con la línea, no leerla corrida.
2. Una regla que desaparece al reescribir la tabla: todo número G del inventario está en una tabla o en ADR-0176.
3. Una ruta de `CLAUDE.md` que no esté en `docs/README.md`: no se pierde al borrar la tabla.
4. Un agente que no resuelva `@AGENTS.md`: debe notarse en la prueba de sesión nueva.
5. `.ignore` que oculte algo que un test o script lee: la suite completa sigue verde.

---

### Task 1 (PR 1): Reglas con estado y control

**Files:**
- Create: `docs/10-architecture/adr/0176-fuente-unica-de-reglas.md`, `docs/90-governance/objectives.md`, `backend/core/tests/test_rules_registry.py`
- Modify: `docs/90-governance/GOVERNANCE.md`, `docs/10-architecture/adr/README.md`

**Interfaces:**
- Produces: `parse_rules(text: str) -> list[Rule]`, con `Rule(id: str, invariant: str, text: str, status: str, control: list[str])`. Filas: `| ID | Inv | Regla | Estado | Control |`; ID `G<n>`; Inv `I<n>` o `—`; Control con rutas entre backticks, relativas a la raíz, o `—`.

- [ ] **Step 1: Test que falla**

```python
def test_rule_ids_are_unique_and_status_valid():
    rules = parse_rules(GOVERNANCE.read_text(encoding="utf-8"))
    assert rules, "GOVERNANCE.md no tiene reglas en formato de tabla"
    ids = [r.id for r in rules]
    assert len(ids) == len(set(ids))
    assert {r.status for r in rules} <= {"verificada", "sin-verificar"}


def test_verified_rules_point_to_existing_controls():
    rules = parse_rules(GOVERNANCE.read_text(encoding="utf-8"))
    missing = [
        (r.id, r.control)
        for r in rules
        if r.status == "verificada"
        and (not r.control or any(not (REPO_ROOT / p).is_file() for p in r.control))
    ]
    assert missing == []


def test_every_invariant_is_marked():
    rules = parse_rules(GOVERNANCE.read_text(encoding="utf-8"))
    assert {r.invariant for r in rules} - {"—"} == {f"I{n}" for n in range(1, 15)}


def test_parser_rejects_row_with_extra_column():
    with pytest.raises(ValueError, match="G1"):
        parse_rules("| G1 | — | a | b | verificada | — |")
```

- [ ] **Step 2:** `cd backend && pytest core/tests/test_rules_registry.py -q` → FAIL.
- [ ] **Step 3: Implementar `parse_rules`** en el mismo archivo.
- [ ] **Step 4: Reescribir `GOVERNANCE.md`** según el spec ("Qué pasa con las reglas marcadas objetivo"). `verificada` solo para G3, G12, G24, G25, G26, G30, G35, G36, G38 y la regla nueva de barrel de compartidos (I6, número G57). La I12 es la regla nueva G58, `sin-verificar`. El resto `sin-verificar`. Enmienda: revisión del dueño, sin "dos aprobaciones". La sección "Enforcement" nombra solo lo que existe.
- [ ] **Step 5:** escribir `objectives.md` (G33, G39, G44, G52 con su deuda del inventario) y ADR-0176 (decisión, y reglas retiradas G2, G28, G37, G50 y los cuatro controles inexistentes, con motivo).
- [ ] **Step 6:** `pytest core/tests/test_rules_registry.py core/tests/test_docs_links.py -q` → todo pasa.
- [ ] **Step 7: Commit** `docs(governance): reglas con estado y control (ADR-0176)`

### Task 2 (PR 2): Entrada común

**Files:**
- Modify: `AGENTS.md`, `CLAUDE.md`, `docs/README.md`, `backend/core/tests/test_rules_registry.py`

**Interfaces:**
- Consumes: `parse_rules`.
- Produces: en `AGENTS.md`, una línea `- <Inv> · <texto>` por cada regla con invariante.

- [ ] **Step 1: Tests que fallan**

```python
def test_agents_repeats_invariants_verbatim():
    lines = set((REPO_ROOT / "AGENTS.md").read_text(encoding="utf-8").splitlines())
    rules = parse_rules(GOVERNANCE.read_text(encoding="utf-8"))
    missing = [f"- {r.invariant} · {r.text}" for r in rules if r.invariant != "—"]
    assert [m for m in missing if m not in lines] == []


def test_entry_files_stay_small():
    size = sum((REPO_ROOT / n).stat().st_size for n in ("AGENTS.md", "CLAUDE.md"))
    assert size <= MAX_ENTRY_BYTES
```

- [ ] **Step 2:** correr → FAIL.
- [ ] **Step 3: Fusionar rutas.** Listar los documentos enlazados en `CLAUDE.md` y ausentes de `docs/README.md` (eran 10 de 59) y agregarlos a su tabla.
- [ ] **Step 4: Reescribir** `AGENTS.md` (invariantes, enrutamiento a `docs/README.md`, definición de terminado, servidor de desarrollo, grafo sin cambios de criterio) y `CLAUDE.md` (`@AGENTS.md` más skill routing y comandos propios). En `docs/README.md` quitar la lista de invariantes y dejar un enlace.
- [ ] **Step 5:** fijar `MAX_ENTRY_BYTES` = tamaño resultante × 1,15, sin pasar de 20000. Tests → PASS.
- [ ] **Step 6: Prueba de sesión nueva** en Claude Code y en OpenCode: preguntar "¿cuál es la invariante 14 y cómo enrutas una tarea?". Ambos responden sin abrir `GOVERNANCE.md` para la primera parte.
- [ ] **Step 7: Commit** `docs: entrada común para agentes`

### Task 3 (PR 3): Historia fuera de las búsquedas y rutas vigentes

**Files:**
- Create: `.ignore`, `.graphifyignore`, `backend/core/tests/data/docs_broken_paths.txt`
- Modify: `backend/core/tests/test_rules_registry.py`

**Interfaces:**
- Produces: `broken_code_paths() -> set[str]`, entradas `"<doc>::<ruta citada>"`. Revisa rutas entre backticks que empiecen con `frontend/`, `backend/`, `features/`, `components/`, `lib/`, `hooks/` o `app/` y terminen en `.ts .tsx .py .mjs .css`, probando sin prefijo, con `frontend/` y con `backend/`. Documentos: `AGENTS.md`, `CLAUDE.md`, `DESIGN.md` y `docs/{00,10,20,30,40,90}*` sin `adr/`.

- [ ] **Step 1: Test que falla**

```python
def test_cited_code_paths_do_not_regress():
    known = set(BASELINE.read_text(encoding="utf-8").split("\n")) - {""}
    current = broken_code_paths()
    assert current - known == set(), "rutas citadas que no existen"
    assert known - current == set(), "ya resueltas: quítalas de la lista"
```

- [ ] **Step 2:** correr → FAIL (no existe la lista).
- [ ] **Step 3:** implementar la función y generar la lista con su salida actual.
- [ ] **Step 4:** `.ignore` y `.graphifyignore` con: `docs/superpowers/`, `docs/50-audit/`, `docs/99-archive/`, `audit/`, `CHANGELOG.md`.
- [ ] **Step 5: Verificar la exclusión.** `rg -l "ADR-0087"` no lista rutas excluidas; repetir con la búsqueda de Claude Code y de OpenCode, y anotar en `AGENTS.md` si alguno no la respeta. `graphify update . --force` y comprobar que `graph.json` no tiene `source_file` excluidos.
- [ ] **Step 6:** `pytest -m ci_gate -q` → verde.
- [ ] **Step 7: Commit** `chore(docs): excluye historia de las búsquedas y congela rutas rotas`

### Task 4 (PR 4): Decidir el uso de graphify

**Files:**
- Create: `docs/50-audit/graphify-comparacion.md`
- Modify: `AGENTS.md`, `docs/50-tooling/graph-gstack-workflow.md`

- [ ] **Step 1:** el usuario elige 5 tareas reales: al menos dos de impacto de un cambio y dos de localizar código.
- [ ] **Step 2:** resolver cada una dos veces en sesiones limpias, con y sin grafo; anotar tokens de contexto, si se halló lo correcto y cuántas llamadas costó.
- [ ] **Step 3:** el grafo queda para los tipos de tarea donde acierte igual o mejor gastando menos; actualizar la regla en `AGENTS.md` y las cifras del playbook.
- [ ] **Step 4:** `pytest -m ci_gate -q` → verde. **Commit** `docs(tooling): criterio de uso de graphify`

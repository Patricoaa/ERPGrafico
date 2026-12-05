# CI en paralelo — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Reducir la espera por PR sin quitar comprobaciones (#483).

**Architecture:** `pytest-xdist` en el backend; trabajos paralelos con un job final en el frontend.

**Tech Stack:** GitHub Actions, pytest-xdist 3.8.0, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-05-ci-en-paralelo-design.md`

## Global Constraints

- Costo cero. Nombres de los checks requeridos: `Frontend`, `Backend`, `Security Scan`.
- `ci_gate` y `migration_test` en serie. Local sigue en serie.
- Un test intermitente se corrige o se aísla; no se reintenta a ciegas.

## Review Focus

- El paso de `master` no corre en el PR: un error ahí solo se vería después de integrar.
- Tests que comparten Redis o archivos entre procesos.
- Un job omitido que cuenta como aprobado (PR 2).

### Task 1: Backend en paralelo (PR 1)

**Files:** `.github/workflows/pipeline.yml`, `docs/40-quality/testing.md`, `docs/40-quality/ci-cd.md`

- [ ] **Step 1:** Comprobar en local la secuencia de `master` (cobertura en paralelo y `--cov-append` en serie)
  con `pytest-cov` en una carpeta temporal. Expected: un `coverage.xml` con ambas partes.
- [ ] **Step 2:** `pytest-xdist==3.8.0` junto a las demás herramientas de test del paso de instalación (no en
  `requirements.txt`, donde no están).
- [ ] **Step 3:** PR: `pytest -m "not migration_test" -n auto`. `master`:
  `pytest -m "not migration_test" -n auto --cov=.` y después `pytest -m migration_test --cov=. --cov-append --cov-report=xml`.
- [ ] **Step 4:** Actualizar los dos documentos. `pytest -m ci_gate` en verde. Commit y PR.
- [ ] **Step 5:** Leer la duración real y los fallos de la ejecución del PR.

### Task 2: Frontend en paralelo (PR 2, sobre `master` con el PR 1)

**Files:** `.github/workflows/pipeline.yml`, los mismos documentos.

- [ ] **Step 1:** Jobs `Frontend · lint y tipos`, `Frontend · tests`, `Frontend · build`, y un job `Frontend` con
  `needs` de los tres e `if: always()` que termina con error salvo que los tres hayan tenido éxito.
- [ ] **Step 2:** Tests sin `--coverage` en PR; con él en `push`.
- [ ] **Step 3:** Subir un error de tipos a propósito: el check `Frontend` debe quedar en rojo. Quitarlo.
- [ ] **Step 4:** Medir; si los tests siguen mandando, proponer separar jsdom y Storybook.

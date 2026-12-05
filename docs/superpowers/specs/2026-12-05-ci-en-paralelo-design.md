# Diseño: CI en paralelo (issue #483)

Fecha: 2026-12-05. Estado: **pendiente de aprobación**. Enfoque A, elegido por el usuario.

## Intención

Esperar menos por cada PR sin quitar comprobaciones. Hoy son unos 20 minutos: manda el job más lento.

## Medición

Último PR completo: `Backend` ~19 min (suite 13,7; migraciones 2,3; `ci_gate` 1; preparación 1,5) y
`Frontend` ~13 min (tests con cobertura 9,2; build 1,6; lint 1,4).

Local, limitado a 4 núcleos, SQLite, `-m "not migration_test"`:

| Corrida | Tiempo | Resultado |
|---|---|---|
| En serie | 18:09 | 3211 pasados |
| `-n 4`, primera | 7:22 | 3211 pasados |
| `-n 4`, segunda | 7:30 | 3211 pasados |

2,4 veces más rápido, sin fallos. Dos corridas no descartan intermitencias, y CI usa Postgres.

## Enfoques

| Enfoque | A favor | En contra |
|---|---|---|
| **A. Paralelizar** (elegido) | Mejora todos los PRs sin quitar comprobaciones | Posibles tests intermitentes |
| B. Saltar suites por carpeta | Ayuda a PRs de solo documentación (5 de 60) | Tests del backend leen `frontend/` y `docs/` |
| C. A y después B | Suma | Dos cosas que mantener |

## Diseño

### PR 1: backend

- `pytest-xdist` en `requirements.txt`, con versión fija.
- Suite de PR: `pytest -m "not migration_test" -n auto`. La de `master`, con cobertura, también en paralelo.
- `ci_gate` y los tests de migración siguen en serie.
- Local no cambia: en serie por defecto.

### PR 2: frontend

- Trabajos paralelos: lint y tipos; tests; build.
- Un job final llamado `Frontend`, requerido por el ruleset, que **falla si cualquiera falló o se canceló**.
  Debe correr siempre: un check requerido que queda omitido cuenta como aprobado.
- En PR los tests corren **sin cobertura**; en `master`, con cobertura y su mínimo.
- Si los tests siguen siendo lo más lento, se separan además jsdom y Storybook (medir antes).

## Objetivo y comprobación

| | Hoy | Meta (estimada) |
|---|---|---|
| `Backend` en PR | ~19 min | ≤ 11 min |
| `Frontend` en PR | ~13 min | ≤ 8 min |

Cada PR informa el tiempo real de su propia ejecución. Un fallo introducido a propósito debe dejar el check
requerido en rojo (PR 2). Si aparece un test intermitente, se corrige o se saca a una corrida en serie; no se
reintenta a ciegas.

## Costo asumido

La cobertura mínima del frontend deja de bloquear el PR: una bajada se verá en `master`, ya integrada.

## Fuera de alcance

Saltar suites por carpeta, reducir lo que corre en `push` a `master` y acelerar tests individuales.

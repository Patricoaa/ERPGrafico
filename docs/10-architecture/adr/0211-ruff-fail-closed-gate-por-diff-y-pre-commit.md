---
id: 0211
title: Ruff fail-closed, gate por diff y pre-commit
status: Accepted
date: 2026-12-12
author: platform-team
---

# 0211 — Ruff fail-closed, gate por diff y pre-commit

**Enmienda:** [GOVERNANCE.md](../../90-governance/GOVERNANCE.md) (bullet de Backend en «What CI enforces today» y la frase «There is no pre-commit hook»). **Relacionado:** [ci-cd.md](../../40-quality/ci-cd.md), `backend/ruff.toml`, `.github/workflows/pipeline.yml`.

## Contexto

El gate de Ruff tenía tres problemas medidos sobre `ruff==0.17.6`:

1. **Fail-open.** El paso contaba hallazgos con `out=$(ruff check . 2>&1 || true)` y un `grep`. Si Ruff fallaba por configuración inválida, error interno o cambio de formato del mensaje, el conteo caía a `0` y el CI pasaba. Un linter roto era indistinguible de un repo limpio.
2. **Sin atribución.** El ratchet comparaba el total (213) contra el total actual (212). Introducir un hallazgo nuevo y corregir uno viejo mantenía el total y pasaba el gate.
3. **Sin enforcement local ni de formato.** No había pre-commit, `ruff format` no se verificaba en CI y `E501` estaba ignorado pese a `line-length = 100` (3.555 hallazgos legacy).

Además, el ruleset era mínimo (`E, F, I, W`): no cubría `B` (bugbear) ni `S` (bandit), y la configuración tenía `per-file-ignores` de `migrations/*` inalcanzables porque la carpeta ya estaba excluida.

## Decisión

1. **Ratchet fail-closed.** El conteo sale de `ruff check --output-format json`; si Ruff sale con código ≥2 o el JSON no parsea, el paso falla. El baseline vive en el workflow (`RUFF_BASELINE`) y se fija en **0**.
2. **Gate por diff en PRs.** `.github/scripts/ruff_diff_gate.py` cruza el JSON de Ruff con los rangos añadidos de `git diff -U0` y solo bloquea hallazgos en líneas nuevas. Se ejecuta con `cwd=backend` y `git diff --relative`: Ruff clasifica los imports (`I001`) según el directorio de trabajo, y ejecutarlo desde la raíz produce cientos de falsos positivos.
3. **`E501` solo en líneas nuevas.** Se mantiene ignorado globalmente (3.555 hallazgos legacy); el diff gate ejecuta una segunda pasada con `--select E501 --config "lint.ignore = []"` y filtra a líneas añadidas.
4. **`B` y `S` fix-first.** Una familia se activa cuando su conteo es 0. `B` queda activa; `S` sigue fuera (54 hallazgos fuera de tests), de modo que el baseline es 0.
5. **Pre-commit con Ruff pinneado.** `.pre-commit-config.yaml` ejecuta `ruff-check --fix` y `ruff-format` sobre archivos backend staged, con `rev: v0.17.6`, la misma versión que CI.
6. **Formato bloqueante en archivos tocados.** `ruff format --check` se ejecuta sobre los archivos del PR. El primer cambio en un archivo legacy puede incluir su reformateo completo; se separa en un commit propio.
7. **Configuración sin muertos.** `exclude` pasa a `extend-exclude` para conservar las exclusiones por defecto de Ruff; se eliminan los `per-file-ignores` de migraciones.

## Consecuencias

- Un Ruff roto ya no puede pasar como «0 hallazgos»; el gate falla cerrado.
- Los PRs reciben anotaciones por línea y no obligan a limpiar la deuda histórica de un archivo legacy para tocarlo.
- `line-length = 100` y el formato pasan a tener efecto sobre código nuevo.
- El primer diff de un archivo legacy puede ser grande por el formateo; se mitiga separándolo en un commit.
- Hay dos sitios con la versión de Ruff (workflow y pre-commit). Deben actualizarse juntos; el baseline es sensible a la versión.
- El gate por diff es código propio (≈250 líneas) con tests de parser; se asume su mantenimiento a cambio de no depender de una action externa.
- `S` de Ruff complementa a Bandit, no lo sustituye: Bandit sigue bloqueando severidad alta y Ruff aporta feedback local y cobertura medium/low.

## Alternativas descartadas

- **reviewdog con `--output-format=rdjson`:** añade una action de terceros y permisos de PR; el repo ya mantiene scripts de CI propios (self-test de gitleaks).
- **Gate de archivo completo:** tocar `treasury/views.py` obligaría a limpiar sus 21 hallazgos históricos, mezclando refactor con el cambio real.
- **Subir el baseline al activar `B`/`S`:** debilita el gate y convierte la deuda nueva en permanente; se prefiere limpiar antes de activar.
- **Solo ratchet global:** no atribuye hallazgos y permite compensar unos con otros.
- **Mantener el gate informativo:** sin enforcement, `ruff format` y `E501` no se aplican.

## Referencias

- [ci-cd.md](../../40-quality/ci-cd.md)
- [GOVERNANCE.md](../../90-governance/GOVERNANCE.md)
- `backend/ruff.toml`
- `.github/workflows/pipeline.yml`
- `.github/scripts/ruff_ratchet.py`
- `.github/scripts/ruff_diff_gate.py`
- Plan: `/home/pato/.opencode/plan/2026-12-12-ruff-hardening-y-pre-commit.md`

## Enmienda 1 (2026-12-12): `S` activa

`S` pasa a `select` con el conteo en 0. `S110` y `S112` quedan ignoradas de forma temporal (41 casos que requieren decidir comportamiento, #707). Los tests ignoran además `S311`, `S603` y `S607`; los datos de demostración y benchmark, `S311`. El resto de excepciones son `noqa` en la línea.

## Enmienda 2 (2026-12-12): sin excepciones tragadas

`S110` y `S112` dejan de ignorarse (#707). Reglas aplicadas a los 41 casos:

- Unidades de categorías distintas: **crear** materiales de una OT falla con el error de conversión; **leer** (costos y listas) conserva el número sin convertir y lo registra.
- El registro de entidades en `apps.py` y la consulta de período en `save()` ya no se protegen: un fallo debe verse.
- El resto estrecha la excepción o la registra.

Al quitar esas protecciones apareció un fallo que tapaban: con la fecha como texto, `save()` no revisaba si el período estaba cerrado. Ahora la fecha se normaliza antes de la consulta.

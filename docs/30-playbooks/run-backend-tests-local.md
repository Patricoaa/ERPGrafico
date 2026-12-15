---
layer: 30-playbooks
doc: run-backend-tests-local
task: "Correr la batería de pruebas del backend en local como lo hace el CI"
triggers: ["pytest local", "batería backend", "fallas solo en local", "ModuleNotFoundError en tests", "weasyprint", "time_machine"]
preconditions:
  - 40-quality/testing.md
validation:
  - pytest -m ci_gate
forbidden:
  - dar por regresión una falla local sin comprobar antes que el entorno esté completo
status: active
owner: core-team
last_review: 2026-12-15
---

# Playbook — Pruebas del backend en local como el CI

Una batería local con **fallas masivas de PDF, códigos de barras, reloj de depuración, datos demo o búsqueda** suele ser un entorno incompleto, no una regresión (caso #764: 37 fallas y 4 errores idénticos en la rama y en `master`; con el entorno completo, cero).

## 0. Dónde correr cada cosa

Medido el 2026-12-15 (dev = VM Oracle, 2 vCPU compartidas con staging):

| Corrida | Local (SQLite) | Dev (PostgreSQL, contenedor `backend`) |
|---|---|---|
| 94 pruebas (PDF, scan, reloj, demo, búsqueda) | 48 s | 93 s |
| `-m ci_gate` | 208 s, 421 pasan | 232 s, **105 fallan** + 1 error de recolección |
| `-m ci_gate -n 2` | n/a | 460 s (el doble: con 2 vCPU xdist no ayuda) |

**El dev no es más rápido ni más completo para la batería.** Dos causas, que no son defectos del código:

- El contenedor `backend` monta solo `backend/`. Las pruebas que leen archivos del repo fuera de él (`scripts/`, `docs/`, `frontend/`, `shared/`, plantillas `.env`: `test_backup`, `test_production_vm`, `test_rules_registry`, `test_frontend_action_alignment`, `accounting/tests/test_vat.py`…) fallan allí con `FileNotFoundError`.
- La imagen no trae `pytest-django`, `pytest-xdist` ni `factory-boy`; `docker compose exec backend pytest` falla de entrada hasta instalarlos (`pip install pytest-django factory-boy`, se pierde al recrear el contenedor).

Orden recomendado:

1. **Local**: `pytest -m ci_gate` y la batería amplia (§2). Es lo más rápido y completo.
2. **Dev**: solo para lo que necesita PostgreSQL real y vive dentro de `backend/` (una app o un archivo concreto, sin `-n`). Requiere `mutagen sync list` con `erpgrafico-oracle … Connected: Yes` (ver [remote-dev-server.md](remote-dev-server.md)).
3. **CI de la PR**: la confirmación final con el repo completo y PostgreSQL.

## 1. Entorno completo

`backend/venv/` está en `.gitignore`. Debe ser un venv real con **todas** las dependencias. Faltan con frecuencia `weasyprint`, `redis`, `time_machine` y `rapidfuzz`, y sin ellas las pruebas fallan con `ModuleNotFoundError` o errores 500.

```bash
cd backend
uv venv venv                       # o: python3 -m venv venv (requiere python3-venv)
# psycopg2 no compila sin libpq-dev: en local se usa el binario
grep -v '^psycopg2==' requirements.txt > /tmp/req-local.txt && echo psycopg2-binary >> /tmp/req-local.txt
uv pip install -p venv/bin/python -r /tmp/req-local.txt \
  pytest pytest-django pytest-cov pytest-xdist==3.8.0 factory-boy ruff==0.17.6
```

Las herramientas de prueba son las que instala el job de backend de `.github/workflows/pipeline.yml`. La extensión Rust (`rust_ext`, PyO3) no es necesaria para esta batería.

## 2. Comandos

```bash
cd backend
export DEBUG=1 CACHE_BACKEND=locmem CHANNEL_BACKEND=locmem   # sin DEBUG=1 exige SECRET_KEY
venv/bin/python -m pytest -m ci_gate                          # lo que bloquea el CI
venv/bin/python -m pytest treasury/tests billing purchasing sales/tests core/tests -n 4
```

- Respeta el `addopts = --nomigrations` de `pytest.ini`. **No pases `-o addopts=""`**: ejecuta las migraciones reales sobre SQLite y falla en la primera con SQL de PostgreSQL (`UPDATE ... rm SET`), con miles de errores falsos.
- `-n 4` (xdist) funciona con SQLite en memoria y baja la batería amplia de ~18 min a ~11 (en una máquina con núcleos de sobra; en la VM de dev, con 2 vCPU, empeora).
- Las pruebas `migration_test` y las sensibles a PostgreSQL se confirman con el CI o, si viven en `backend/`, en el dev.

## 3. Cómo distinguir entorno de regresión

1. Corre la prueba fallida sola y lee el primer `E` del traceback: `ModuleNotFoundError` o 500 por import → entorno.
2. Compárala contra `origin/master` en un `git worktree` temporal (no uses `git stash`: la lista es compartida entre worktrees) y diff de los IDs `FAILED`/`ERROR`. Si son idénticos, la rama no los causa.
3. Solo entonces trátala como defecto del código.

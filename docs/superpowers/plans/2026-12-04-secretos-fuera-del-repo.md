# Secretos fuera del repositorio — plan de implementación

> **Ejecutado** el 2026-12-05 en el PR #469. Los pasos de abajo quedan como registro; la configuración vigente es la de `.gitleaks.toml` y `.github/workflows/pipeline.yml`. No se hizo la prueba con un secreto inventado en el propio PR (se probó el paso de CI en un repositorio desechable).
>
> Menores sin resolver: no se escanean las resoluciones de merge; formatos sin cubrir (`@` en la contraseña, `postgresql+driver://`, `smtp://`); un PR puede modificar su propio escaneo; la excepción de `curl` es amplia; el test de nombres no cubre `*.key`, `*.sql` ni `prod.env`.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** dejar de versionar archivos con credenciales y hacer que CI rechace secretos nuevos.

**Architecture:** primero se sacan los `.env` del seguimiento con un test determinista que impide que vuelvan. Después se agrega `gitleaks` al job `Security Scan`, que ya es requerido, escaneando solo los commits nuevos.

**Tech Stack:** pytest (`ci_gate`), GitHub Actions, `ghcr.io/gitleaks/gitleaks:v8.30.1`, Docker Compose, Mutagen.

**Spec:** [diseño de la etapa 2, adenda](../specs/2026-12-04-fuente-unica-de-reglas-design.md)

## Global Constraints

- No se imprime ningún valor secreto en terminal, logs de CI, commits ni PR (`--redact` siempre).
- Costo cero: sin servicios pagados ni licencias.
- Solo bloquea lo nuevo. El historial no se escanea en el gate.
- No se reescribe el historial de git.
- La descripción del PR no detalla qué estuvo expuesto.

## Precondición (la hace el usuario)

Las credenciales nuevas **no** se escriben en `.env.dev` ni `.env.devcloud` hasta que la Tarea 1 esté mergeada, o se escriben sin hacer commit.

## Review Focus

1. Al hacer `git pull`, git borra el `.env.dev` local: debe existir copia y restaurarse.
2. Mutagen sincroniza `.env.dev` en dos sentidos: el borrado no debe llegar al servidor.
3. Un clon nuevo sin `.env.dev`: `docker compose` debe fallar con un camino claro para crearlo.
4. El E2E nocturno usa `env_file: .env.dev`: no debe depender de un archivo versionado.
5. Un push cuyo `before` es todo ceros (rama nueva): el escaneo no debe romperse.

---

### Task 1: Sacar los `.env` del seguimiento

**Files:**
- Create: `backend/core/tests/test_no_tracked_secrets.py`
- Modify: `.github/workflows/e2e-nightly.yml`, `.env.example` (solo comentarios)
- Delete del índice: `.env.dev`, `.env.devcloud`, `backend/db.sqlite3.bak`

**Interfaces:**
- Produces: el marcador `ci_gate` cubre que no haya archivos sensibles versionados.

- [ ] **Step 1: Escribir el test que falla**

```python
"""Ningún archivo con credenciales o datos puede estar versionado."""
import re
import subprocess
from pathlib import Path

import pytest
from django.conf import settings

pytestmark = pytest.mark.ci_gate

REPO_ROOT = Path(settings.BASE_DIR).parent
FORBIDDEN = re.compile(r"(^|/)\.env(\.(?!example$)[^/]+)?$|\.(sqlite3?|db|dump|pem|p12|pfx)(\.bak)?$")


def test_no_sensitive_files_are_tracked():
    tracked = subprocess.run(
        ["git", "-C", str(REPO_ROOT), "ls-files"], capture_output=True, text=True, check=True
    ).stdout.splitlines()
    assert [p for p in tracked if FORBIDDEN.search(p)] == []
```

- [ ] **Step 2: Verificar que falla**

Run: `cd backend && pytest core/tests/test_no_tracked_secrets.py -q`
Expected: FAIL listando `.env.dev`, `.env.devcloud`, `backend/db.sqlite3.bak`.

- [ ] **Step 3: Respaldar los archivos locales**

Copiar `.env.dev` y `.env.devcloud` del checkout principal a una carpeta fuera del repositorio y confirmar que existen. Ejecutar `mutagen sync pause erpgrafico-sync`.

- [ ] **Step 4: Quitar del índice**

Run: `git rm --cached .env.dev .env.devcloud backend/db.sqlite3.bak`
`.gitignore` ya excluye `.env.*`, no se modifica.

- [ ] **Step 5: Hacer que el E2E genere su propio `.env.dev`**

En `e2e-nightly.yml`, paso nuevo antes de `Start services` que escriba `.env.dev` con valores desechables: `DATABASE_URL` apuntando a `db:5432` con el usuario, clave y base por defecto de `docker-compose.yml`; `DJANGO_SECRET_KEY=ci-e2e-not-a-secret`; `DEBUG=1`; `USE_S3=False`. El resto ya lo fija `docker-compose.e2e.yml`.

- [ ] **Step 6: Corregir el encabezado de `.env.example`**

Indicar `cp .env.example .env.dev` y que `.env.devcloud` se crea igual.

- [ ] **Step 7: Verificar**

Run: `cd backend && pytest core/tests/test_no_tracked_secrets.py -q` → 1 passed.
Run: `gh workflow run e2e-nightly.yml --ref <rama>` → el paso `Start services` y `Wait for backend` terminan bien (los tests E2E pueden seguir fallando; hoy fallan).

- [ ] **Step 8: Commit**

`git commit -m "chore(security): deja de versionar archivos de entorno y respaldos de BD"`

- [ ] **Step 9: Tras el merge, restaurar y comprobar**

En el checkout principal: `git pull`, restaurar los dos archivos desde la copia, `mutagen sync resume erpgrafico-sync`, y confirmar que `.env.dev` existe en local y en `pato@192.168.1.86:ERPGrafico/`. Ahora sí se escriben las credenciales nuevas.

### Task 2: Detección de secretos en CI

**Files:**
- Create: `.gitleaks.toml`
- Modify: `.github/workflows/pipeline.yml` (job `security`)

**Interfaces:**
- Consumes: el job `Security Scan` ya es check requerido; no se toca el ruleset.

- [ ] **Step 1: Crear la configuración**

`.gitleaks.toml` con `[extend] useDefault = true` y dos reglas propias, porque las predeterminadas son para claves de proveedor:
- `url-with-password`: esquema `postgres(ql)?` o `rediss?` con `usuario:clave@host`, con allowlist para hosts `db`, `redis`, `localhost`, `127.0.0.1` y la clave de ejemplo `PASSWORD`.
- `env-secret-assignment`: `DJANGO_SECRET_KEY` o `AWS_SECRET_ACCESS_KEY` seguidos de un valor de 16 caracteres o más, con allowlist para `ci-`, `django-insecure-`, `dev-only`.

- [ ] **Step 2: Probar que detecta**

En una carpeta temporal, crear un archivo con un valor **inventado** para cada regla y correr:
`docker run --rm -v "$TMP:/scan" -v "$PWD/.gitleaks.toml:/cfg.toml" ghcr.io/gitleaks/gitleaks:v8.30.1 dir /scan --config /cfg.toml --redact`
Expected: salida distinta de cero con 2 hallazgos, valores como `REDACTED`.

- [ ] **Step 3: Probar que no molesta**

Run: mismo comando con `dir` sobre un `git archive` de `HEAD` extraído en carpeta temporal.
Expected: 0 hallazgos. Cada falso positivo se resuelve con una allowlist estrecha (ruta y regla), nunca desactivando la regla.

- [ ] **Step 4: Agregar el paso al job `security`**

`actions/checkout` con `fetch-depth: 0`. Paso `Secret scan (blocking, new commits only)` que ejecuta `git /repo --config /repo/.gitleaks.toml --redact --log-opts=<rango>`, con rango:
- PR: `origin/${{ github.base_ref }}..HEAD`
- push: `${{ github.event.before }}..${{ github.sha }}`; si `before` es todo ceros, `-1 ${{ github.sha }}`

- [ ] **Step 5: Probar el gate en el PR**

Commit con un valor inventado → `Security Scan` en rojo. Quitarlo reescribiendo ese commit en la rama del PR (nunca en `master`) → verde.

- [ ] **Step 6: Commit**

`git commit -m "ci(security): detecta secretos en los commits nuevos"`

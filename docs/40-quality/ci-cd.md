---
layer: 40-quality
doc: ci-cd
status: active
owner: platform-team
last_review: 2026-12-07
---

# CI / CD

> **Estado actual (2026-12-07):** `CI Pipeline` corre en cada PR y en cada push a `master`, y **todo su resultado bloquea**. `master` está protegida por un ruleset: solo se cambia por PR con los checks **Frontend**, **Backend** y **Security Scan** en verde.
> **No existe entorno de producción ni staging.** El único entorno activo es el dev server (`pato@192.168.1.86`).
> Las imágenes para un entorno de pruebas en Oracle se publican con `images.yml` (ver «Imágenes y despliegue de pruebas»); el despliegue automático lo hace la propia VM por consulta (ver «Despliegue automático de pruebas»).

## Pipeline (`.github/workflows/pipeline.yml`)

```
[push/PR] → Frontend · Backend · Security Scan   (jobs en paralelo)
```

### Frontend jobs (Node 26)

Tres jobs en paralelo y un job final `Frontend`, que es el check requerido y falla si cualquiera no terminó
con éxito (#483). Cada uno hace su `npm ci --legacy-peer-deps`.

```yaml
# Frontend · lint y tipos
- npm audit --omit=dev --audit-level=high   # hard gate: dependencias de runtime high/critical
- npm run lint -- --quiet   # hard gate: solo errores; los warnings los controlan los ratchets
- npm run type-check        # hard gate
# Frontend · tests
- npx playwright install --with-deps chromium   # stories de Storybook
- npm run test -- --run     # hard gate en PR (NODE_OPTIONS=--max-old-space-size=4096)
- npm run test -- --run --coverage   # en push a master: además exige el mínimo de cobertura
# Frontend · build
- npm run build             # hard gate
```

### Backend job (Python 3.12, Postgres 15, Redis 7)

```yaml
- pip install -r requirements.txt        # versiones fijadas (==)
- pip install ruff==0.17.6 … pip-audit   # ruff fijado: el ratchet cuenta hallazgos
- pip-audit                # hard gate: CVE en el entorno instalado (transitivas incluidas)
- ruff check . --select F821 --config "lint.extend-select = []"  # hard gate: nombres indefinidos
- python ../.github/scripts/ruff_ratchet.py --baseline 0         # ratchet fail-closed (JSON)
- python ../.github/scripts/ruff_diff_gate.py --base "origin/<base>"  # PR: líneas nuevas + format
- python -m unittest discover -s ../.github/scripts/tests        # self-test del gate
- python manage.py check
- python manage.py makemigrations --check --dry-run
- pytest -m ci_gate        # hard gate: invariantes y conteo de queries (ADR-0118)
- pytest -n auto           # hard gate: suite completa en paralelo; cobertura en master (ver testing.md)
```

### Ruff

La configuración vive en `backend/ruff.toml` y la versión está fijada en `ruff==0.17.6`.
No actualices Ruff sin actualizar el baseline en el mismo PR: el ratchet cuenta hallazgos y
una versión nueva cambia el número.

- **Ratchet fail-closed.** `ruff_ratchet.py` cuenta el array JSON de `ruff check .`. Si Ruff
  falla (código ≥2), la configuración es inválida o el JSON no parsea, el paso falla. El
  baseline es **0** (`RUFF_BASELINE` en el workflow) y no se sube: un hallazgo nuevo se corrige
  o lleva un `# noqa` con su motivo.
- **Gate por diff.** `ruff_diff_gate.py` solo corre en PRs y solo bloquea hallazgos en líneas
  añadidas. Tocar un archivo legacy no obliga a limpiar su deuda histórica. También ejecuta
  `ruff format --check` sobre los archivos tocados.
- **`E501`.** Ignorado en global (3.555 hallazgos legacy); el diff gate lo reactiva para las
  líneas nuevas. `line-length = 100` aplica a código nuevo.
- **Migraciones.** Excluidas con `extend-exclude`; no se lintean.
- **`B` y `S`.** Activos (`select` en `ruff.toml`). `S` complementa a Bandit (que sigue
  bloqueando severidad alta). No se traga un `Exception` genérico: se estrecha o se registra en el
  log; si hay una escritura dentro del `try`, lleva su propio `transaction.atomic()`.

En local, desde `backend/`:

```bash
ruff check .              # o: uvx ruff@0.17.6 check .
ruff format <archivos>    # formatea solo lo que tocas
python ../.github/scripts/ruff_diff_gate.py --base origin/master   # simula el gate de un PR
```

`pre-commit` es opcional para mergear, pero mueve el feedback antes del push:

```bash
uvx pre-commit install
uvx pre-commit run --files backend/<archivo>
```

Los hooks ejecutan `ruff check --fix` y `ruff format` con la misma versión pinneada que CI.
No ejecutes `pre-commit autoupdate` sin actualizar el pin del workflow y el baseline en el mismo PR.

### Security job

```yaml
- gitleaks git . -v --redact --log-opts="--diff-merges=first-parent <rango>"  # hard gate: secretos en commits nuevos
- ./.github/scripts/secret-scan-selftest.sh .gitleaks.toml "$LOG_OPTS_EXTRA" # hard gate: las reglas siguen detectando
- bandit -r ./backend -ll   -x ./backend/tmp   # informa medium/low
- bandit -r ./backend -lll  -x ./backend/tmp   # hard gate: severidad high
```

El escaneo de secretos cubre solo commits nuevos (`origin/<base>..HEAD` en PR, `before..sha` en push)
y usa `--diff-merges=first-parent` para ver también lo resuelto en un merge, que `git log` oculta por
defecto. Reglas, `keywords` y allowlists viven en `.gitleaks.toml`; el script de self-test demuestra
que los formatos cubiertos y el caso de merge siguen fallando si alguien debilita la configuración.

Un falso positivo de Bandit se anota en la línea con `# nosec <ID>: <motivo>`; nunca se silencia el
paso. Un secreto real detectado ya está en el remoto: primero se rota, después se quita.

## Dependencias

- **Versiones fijadas.** `backend/requirements.txt` usa `==` para toda dependencia directa; `frontend/package-lock.json` fija el árbol de npm. `overrides` en `package.json` fuerza versiones parcheadas de transitivas (`rollup`, `handlebars`) mientras su paquete padre no las adopte.
- **Dependabot** (`.github/dependabot.yml`): semanal para npm y pip (menores y parches agrupados en un PR; mayores de a una), mensual para GitHub Actions e imágenes Docker. Sus PR pasan por el mismo CI.
- **Deuda conocida:** `@sentry/nextjs` 8 → 11 (tres mayores) queda pendiente; sus alertas restantes son moderadas.

## Branch strategy

- `master` — ruleset «master: PR + CI verde»: PR obligatorio (0 aprobaciones), checks **Frontend**, **Backend** y **Security Scan**, sin force-push ni borrado. **Sin bypass para administradores.**
- Feature branches: `feat/…`, `fix/…`, `refactor/…`, `chore/…`, `ci/…`.
- Un commit de un PR **no** debe contener el literal de salto de CI de GitHub en su mensaje: GitHub no correría los checks y el PR no se podría mergear.

## Release flow

`release.yml` corre en cada push a `master` y hace el bump con `standard-version` (commit `chore(release): vX.Y.Z` marcado para saltar CI + tag). Empuja con la deploy key `release-bot` (secret `RELEASE_DEPLOY_KEY`), la única exención del ruleset. Ver [versioning-policy.md](../90-governance/versioning-policy.md).

## Secrets en CI

- GitHub Actions secrets para tokens (`RELEASE_DEPLOY_KEY`).
- Nunca en logs (`::add-mask::` en generados).
- Preferir OIDC de corta vida sobre API keys permanentes.

## Environments

| Env | Branch | Auto-deploy | Data | Estado |
|-----|--------|-------------|------|--------|
| dev server | n/a (Mutagen sync desde local) | n/a | synthetic (`setup_demo_data`) | **activo** |
| staging | — | — | — | **no existe** |
| prod | — | — | — | **no existe** |

Tras desplegar código que toque el registro de búsqueda, correr `python manage.py rebuild_search_index --clear`.

## Imágenes y despliegue de pruebas (`.github/workflows/images.yml`)

Al mergear a `master` (o a mano desde Actions) se construyen **backend y frontend para amd64 y arm64**
(runners nativos: son gratuitos en repositorios públicos) y se publican en GHCR:

| Imagen | Etiqueta |
|---|---|
| `ghcr.io/patricoaa/erpgrafico/erp-backend` | `sha-<7 caracteres>` y `master` |
| `ghcr.io/patricoaa/erpgrafico/erp-frontend` | `sha-<7 caracteres>-stg` y `master-stg` |

- El frontend **fija `NEXT_PUBLIC_API_URL` al construir** (el código exige una URL absoluta: `next.config.ts`
  hace `new URL(...)`). Por eso la imagen sirve solo para un entorno; el sufijo `-stg` lo recuerda. La URL sale
  de la variable del repositorio `STG_API_URL` (sin ella, `http://localhost:8080/api`, acceso por túnel SSH). Con la variable `PROD_API_URL` se construye además `erp-frontend:sha-<7>-prod`; producción se despliega a mano con `scripts/deploy-prod.sh` (no usa el timer).
- `docker-compose.prod.yml` conserva `build:` y agrega `image:` con `ERP_TAG` (por defecto `local`): sin `ERP_TAG`
  se construye en el servidor como antes; con `ERP_TAG` se descarga.
- `ERP_TAG` y `ERP_ENV` los lee Compose del shell o de un `.env` junto al compose, **no de `.env.prod`**.
- En la VM de pruebas: `./scripts/deploy-staging.sh sha-1a2b3c4` descarga, reemplaza, **reinicia nginx** (resuelve
  la IP del backend solo al arrancar; sin reinicio responde 502) y espera a que la API conteste.
- Si el paquete en GHCR quedó privado, la VM necesita `docker login ghcr.io` con un token de lectura de paquetes,
  o cambiar la visibilidad del paquete a pública.

## Despliegue automático de pruebas (pull)

La VM pregunta a GitHub; GitHub nunca entra a la VM. No hay puertos abiertos ni secretos de GitHub con acceso a la red.

```
timer (5 min) → staging-autodeploy.sh → API pública de GitHub: último run exitoso de images.yml en master
                                       → ¿sha distinto del desplegado (ERP_TAG en ~/erp/.env)?
                                       → descarga compose, nginx y scripts de ese sha → deploy-staging.sh
```

- Un sha que falla se guarda en `~/.erp-deploy/failed` y **no se reintenta**; se avisa a Healthchecks (`/fail`).
- Control manual: `touch ~/.erp-deploy/pause` pausa; `rm ~/.erp-deploy/failed` permite reintentar.
- `~/.erp-deploy.env` admite `HEALTHCHECK_URL=https://hc-ping.com/<uuid>` (ping cuando está al día o tras desplegar).
- Solo despliega lo que ya pasó el CI: `images.yml` corre al mergear a `master`, que está protegida.
- Este mecanismo es **solo para pruebas**. Producción se desplegará de forma deliberada (con aprobación).

### Instalación en la VM (una vez)

La guía completa para crear la VM, Cloudflare y el resto está en [deploy-oracle-vm.md](../30-playbooks/deploy-oracle-vm.md); lo siguiente es solo la parte del timer.

```bash
# 1. Desde tu PC: enviar los archivos nuevos (mismo rsync de la etapa A), luego en la VM:
cd ~/erp && chmod +x scripts/*.sh
# 2. Probar sin desplegar nada:
DRY_RUN=1 ./scripts/staging-autodeploy.sh
# 3. Instalar el timer:
sudo cp deploy/systemd/erp-autodeploy.service deploy/systemd/erp-autodeploy.timer /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now erp-autodeploy.timer
# 4. Ver:
systemctl list-timers erp-autodeploy.timer
journalctl -u erp-autodeploy.service -n 30 --no-pager
```

Las unidades suponen el usuario `ubuntu` y la carpeta `/home/ubuntu/erp`.

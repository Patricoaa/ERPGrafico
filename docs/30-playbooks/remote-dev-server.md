---
layer: 30-playbooks
doc: remote-dev-server
task: "Usar el servidor de desarrollo remoto (SSH + Mutagen)"
triggers: ["dev server", "dev.imprentapyp.com", "dev en oracle", "mutagen-oracle", "servidor remoto", "servidor de desarrollo", "ssh", "mutagen", "correr tests", "qa local", "levantar entorno", "192.168.1.86", "logs del servidor"]
status: active
owner: core-team
last_review: 2026-12-07
kind: environment-contract
preconditions:
  - Acceso SSH con llave a pato@192.168.1.86
  - Mutagen instalado en la máquina local
validation:
  - "mutagen sync list muestra erpgrafico-sync Connected: Yes"
  - "ssh pato@192.168.1.86 'docker compose -f ~/ERPGrafico/docker-compose.yml ps' lista los contenedores Up"
forbidden:
  - Ejecutar git en el servidor (el espejo remoto no tiene .git)
  - Usar el servidor si la sincronización Mutagen no está activa
---

# Remote Dev Server — entorno de desarrollo siempre disponible

> **Servidor por defecto: el dev de Oracle (§11).** Este documento describe además el servidor de casa (`192.168.1.86`), que queda como respaldo
> y solo se usa si el usuario lo pide. Los agentes siguen las reglas de `AGENTS.md`.

> **Contrato para agentes de IA:** existe un único entorno de desarrollo, corriendo en un servidor
> dedicado en la LAN. Siempre está disponible (mientras el host esté encendido) y es el lugar donde se
> **ejecutan** los contenedores, migraciones, tests y QA. **No existe entorno de producción todavía** —
> el proyecto está en fase de desarrollo. Ver [project-overview.md](../00-context/project-overview.md#environments).

---

## 1. Acceso

```bash
ssh pato@192.168.1.86          # acceso con llave (sin password)
cd ERPGrafico                  # equivale a /home/pato/ERPGrafico
```

| Dato | Valor |
|------|-------|
| Host | `192.168.1.86` |
| Usuario | `pato` |
| Home | `/home/pato` |
| Proyecto | `/home/pato/ERPGrafico` (`cd ERPGrafico`) |
| Compose project | `erpgrafico` |
| URL app (nginx) | `http://192.168.1.86` |
| URL frontend directo | `http://192.168.1.86:3000` |

> ⚠️ **El directorio `/home/pato/ERPGrafico` es un espejo de Mutagen, no un clon Git.**
> No tiene `.git` (`mutagen.yml` ignora `vcs`). El repositorio git vive **solo en la máquina local**
> (`/home/pato/Nextcloud/Pato/Aplicaciones/ERPGrafico`). Nunca ejecutes `git` en el servidor.

> ℹ️ En el mismo host conviven otros proyectos (p. ej. `kayfabedw`, `odoo`). Filtra por
> `erpgrafico-*` al inspeccionar contenedores.

### Archivos de entorno (no versionados)

`.env.dev` y `.env.devcloud` **no** están en el repositorio: contienen credenciales. En un clon nuevo
hay que crearlos antes de levantar el stack:

```bash
cp .env.example .env.dev        # docker compose
cp .env.example .env.devcloud   # docker-compose.cloud-dev.yml
```

Completar los valores reales según [dev-cloud-local-setup.md](dev-cloud-local-setup.md). Sin
`.env.dev`, `docker compose` falla con `env file .env.dev not found`. Mutagen los sincroniza en ambos
sentidos: la copia local es también la del servidor, así que no los borres desde el servidor.

---

## 2. Servicios corriendo

| Contenedor | Puerto host | Notas |
|------------|-------------|-------|
| `erpgrafico-nginx-1` | `80` | reverse proxy (frontend + `/api`) |
| `erpgrafico-frontend-1` | `3000` | Next.js (App Router) |
| `erpgrafico-backend-1` | `8100` | Django + DRF (Daphne) |
| `erpgrafico-db-1` | `5433` → 5432 | PostgreSQL |
| `erpgrafico-redis-1` | `6379` | cache + broker Celery |
| `erpgrafico-celery-worker-1` | interno | tareas async |
| `erpgrafico-celery-beat-1` | interno | scheduler |

```bash
# Estado de los servicios
ssh pato@192.168.1.86 'cd ~/ERPGrafico && docker compose ps'
```

---

## 3. Contrato Mutagen (obligatorio antes de tocar el servidor)

El código local se replica al servidor con **Mutagen** (two-way sync). Si el sync está caído, el
servidor ejecuta una **versión vieja** del código. Por eso, **antes de cualquier comando contra el
servidor**, verifica el sync:

### 1. Verificar

```bash
mutagen sync list        # buscar: erpgrafico-sync ... Beta: Connected: Yes
mutagen sync monitor     # vista en vivo (Ctrl+C para salir)
```

La sesión se llama **`erpgrafico-sync`**:
- Alpha (local): `/home/pato/Nextcloud/Pato/Aplicaciones/ERPGrafico`
- Beta (remoto): `pato@192.168.1.86:/home/pato/ERPGrafico`

### 2. Si está caído → intentar activarlo

Desde la raíz del repo local:

```bash
mutagen project start          # arranca la sesión definida en mutagen.yml
# o bien:
mutagen sync resume erpgrafico-sync
```

### 3. Si no se puede activar → avisar al usuario

Si tras intentarlo el sync sigue sin conectar, **detente y avisa al usuario** explicando que el
servidor de desarrollo no está sincronizado. **No operes contra el servidor con código desactualizado.**
Puedes pedirle que ejecute `mutagen project start` y que revise conectividad/VPN con `192.168.1.86`.

---

## 4. Instalación de Mutagen (solo máquina local, una vez)

Mutagen requiere el binario y el bundle de agentes (se inyecta en el servidor).

```bash
cd /tmp
wget https://github.com/mutagen-io/mutagen/releases/download/v0.18.0/mutagen_linux_amd64_v0.18.0.tar.gz
tar -xzvf mutagen_linux_amd64_v0.18.0.tar.gz
sudo mv mutagen /usr/local/bin/
sudo mv mutagen-agents.tar.gz /usr/local/bin/
```

Y la llave SSH sin password:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/id_ed25519 -N ""
ssh-copy-id pato@192.168.1.86
ssh pato@192.168.1.86 'pwd'    # debe imprimir /home/pato
```

> ⚠️ Si omites mover `mutagen-agents.tar.gz`, Mutagen falla con `unable to locate agent bundle`.

La configuración vive en `mutagen.yml` (raíz del repo). Ignora `vcs`, `node_modules`, `.next`,
`__pycache__`, `venv`, datos de Postgres/Redis, y directorios de IDE; **mantiene** `.env.dev` y
`frontend/.env.local`.

---

## 5. Flujo de trabajo diario

1. Editas código **en local**. Mutagen lo empuja al servidor en milisegundos.
2. Los contenedores detectan el cambio → Next.js Fast Refresh / Django auto-reload.
3. Navegas `http://192.168.1.86` (o `http://192.168.1.86:3000`).

No hay que reiniciar nada para el 95% de los cambios.

---

## 6. Comandos canónicos (vía SSH + `docker compose exec`)

Todos los comandos de aplicación se ejecutan **dentro de los contenedores**, no en el host.

```bash
ssh pato@192.168.1.86
cd ~/ERPGrafico

# Migraciones
docker compose exec backend python manage.py makemigrations
docker compose exec backend python manage.py migrate

# Datos de demo / superusuario
docker compose exec backend python manage.py setup_demo_data
# Reinicia el entorno: vacía TODAS las tablas, borra los archivos subidos (media/ o los buckets
# configurados), la caché y la cola de Celery. Muestra cuántos archivos caerán y pide escribir el
# nombre de la base (solo con DEBUG). No usar si el bucket se comparte con otro entorno.
docker compose exec backend python manage.py setup_demo_data --purge
# Igual, pero conserva los datos y el logo de la empresa, la configuración de documentos y las
# credenciales de Nextcloud, SII, SimpleAPI y terminales de cobro (TUU). No conserva los usuarios ni
# sus cuentas de Nextcloud.
docker compose exec backend python manage.py setup_demo_data --purge --keep-settings
# Además de lo base, crea operaciones (clientes, pedidos de venta de borrador a despachado, facturas,
# cobros, OT, compras, POS, devolución y nota de crédito) por los servicios del dominio.
# Equivale a DEMO_WITH_TRANSACTIONS=1; --transactions-scale N multiplica el volumen.
# No se duplica: si ya hay pedidos no hace nada (usa --purge para empezar de cero).
docker compose exec backend python manage.py setup_demo_data --purge --with-transactions
docker compose exec backend python manage.py createsuperuser

# Tests
docker compose exec backend pytest
docker compose exec frontend npm run test

# Dependencias
docker compose exec frontend npm install <paquete>
docker compose exec backend pip install <paquete>

# Logs
docker compose logs -f                 # todos
docker compose logs -f frontend        # Next.js / React
docker compose logs -f backend         # Django
docker compose logs -f celery-worker   # tareas async

# Hard reset de caché Next.js (tras editar next.config.ts)
docker compose exec frontend sh -c "rm -rf .next/*" && docker compose restart frontend

# Recursos del host
docker stats
htop
```

Nota de red: `.env.dev` del servidor usa `ALLOWED_HOSTS=...,192.168.1.86` y
`NEXT_PUBLIC_API_URL=http://192.168.1.86/api`.

---

## 7. Troubleshooting

| Síntoma | Causa | Solución |
|---------|-------|----------|
| `project already running` pero `no matching sessions exist` | sesión Mutagen sucia | `mutagen project terminate && mutagen daemon stop && mutagen daemon start && mutagen project start` |
| La interfaz no refleja cambios | el sync está caído (ver §3) | verificar/reactivar Mutagen; si no, avisar al usuario |
| La UI local no carga | acceso por ruta equivocada | usar `http://192.168.1.86` (o port-forward SSH) |
| `git: not a repository` en el servidor | el espejo no tiene `.git` (por diseño) | usar git solo en local |
| `frontend` se reinicia en bucle tras «Creating turbopack project», sin error; el kernel registra `trap invalid opcode in next-swc…node` | La CPU del servidor no soporta el binario nativo de Next ≥ 16.4 (ver §10) | reinstalar Next 16.1.1 en el volumen (§10) |
| `Memory cgroup out of memory: Killed process ... (next-server)` | Turbopack supera el techo de memoria del contenedor en sesiones largas (ver §8) | `docker compose restart frontend`; revisar §8 |

---

## 8. OOM del next-server (`memory cgroup out of memory`)

**Síntoma:** el kernel (vía `dmesg` o avisos del host) muestra `Memory cgroup out of memory: Killed process ... (next-server)` y el contenedor `erpgrafico-frontend-1` aparece reiniciado (`.State.RestartCount` > 0 en `docker inspect`).

**Causa:** `next dev --turbo` (Turbopack) acumula memoria a lo largo de la sesión —grafo de módulos + caché persistente en RAM— al compilar las ~170 rutas on-demand en un host de 2 vCPU. `--max-old-space-size` solo limita el heap JS del proceso Node, **no** la memoria nativa de Turbopack, así que la RSS crece libre hasta tocar el techo del cgroup y entonces **mata el kernel el proceso** (no hay stack trace de Node).

**Mitigaciones aplicadas (2026-10-22):**

| Dónde | Cambio |
|-------|--------|
| `docker-compose.yml` (frontend) | `memory: 5G → 6G` (memswap 10G; host 6.8G + 4G swap absorben el pico puntual de compile) |
| `docker-compose.yml` (celery-worker) | `--concurrency=2 → 1` (~150 MB más de colchón para el frontend) |
| `frontend/next.config.ts` | `experimental.optimizePackageImports`: radix-ui, @tanstack/react-table, react-day-picker, framer-motion, @dnd-kit, @nivo/* — reduce el grafo por ruta (lucide-react y date-fns ya vienen en los defaults de Next) |
| caché `next_cache` | limpieza manual (`rm -rf .next/*` + restart) si las compactaciones de Turbopack se vuelven costosas en los logs |

**Si vuelve a pasar:**
1. `docker stats` en vivo mientras compilas → ver a cuánto se acerca el frontend a su techo.
2. `docker compose restart frontend` libera toda la memoria de la sesión de inmediato.
3. `free -h` → si swap está al límite, mira qué más consume: `ps aux --sort=-rss | head`.

**Limpieza automática (crontab de `pato` en el server):**

| Cuándo | Qué | Comando |
|--------|-----|---------|
| Lunes 04:10 | build cache con tope (5 GB) + imágenes *dangling* | `scripts/server-cleanup.sh disk` |
| Cada 45 min | si el frontend supera **88 %** del techo → `docker compose restart frontend` controlado | `scripts/server-cleanup.sh ram` |

- El script vive en [`scripts/server-cleanup.sh`](../../scripts/server-cleanup.sh) (llega al server por Mutagen) y deja trazas vía `logger -t erpgrafico-cleanup`.
- La guardia `ram` es **mejor que el OOM-kill**: un reinicio elegido siempre gana a un kill del kernel en mitad de un compile. No entra en bucle (tras reiniciar el frontend baja a ~0,5 GiB y el pico de cold compile ronda 2,7 GiB).
- La limpieza de `.next` **no se automatiza**: cada limpieza cuesta ~3 min de recompilación en frío — solo manual (arriba).
- El journal del sistema (~1 GB) tampoco: requiere `sudo journalctl --rotate && sudo journalctl --vacuum-size=200M` de vez en cuando.

## 9. Reloj de depuración

Permite probar el cuadre fiscal y otros procesos por fecha moviendo la hora del servidor de desarrollo (ADR-0139 D4, enmendado por ADR-0192). Se activa solo con tres llaves:

1. Backend: `DEBUG=True` **y** `DEBUG_CLOCK_ENABLED=1`.
2. Usuario: `is_superuser` (cualquier otro autenticado recibe 404).
3. Frontend: build de desarrollo/pruebas (`NODE_ENV != production`) o `NEXT_PUBLIC_DEBUG_TOOLS=true` explícito.

Fuera de eso el endpoint responde 404, la pestaña no aparece y el middleware es un no-op. Si `DEBUG_CLOCK_ENABLED=1` queda con `DEBUG=False`, `manage.py check` falla con `core.E001`.

**Activar**

1. Agregar `DEBUG_CLOCK_ENABLED=1` a `.env.dev` del servidor de desarrollo (`env_file` de `backend`, `celery-worker` y `beat`).
2. `time-machine==3.6.0` es un requisito nuevo: instalarlo con `docker compose exec backend pip install -r requirements.txt` (y lo mismo en `celery-worker`) o reconstruir la imagen.
3. Reiniciar `backend` y `celery-worker`.
4. La UI no necesita configuración extra en dev o e2e. Solo un build de producción de pruebas requiere `NEXT_PUBLIC_DEBUG_TOOLS=true` en el build (o `--build-arg NEXT_PUBLIC_DEBUG_TOOLS=true` en Docker). No basta reiniciar: `NEXT_PUBLIC_*` se inlinea.

**En staging** (`~/erp`): la imagen `-stg` ya se construye con `NEXT_PUBLIC_DEBUG_TOOLS=true` (`images.yml`); la `-prod`, no. Falta poner `DEBUG=1`, `DEBUG_CLOCK_ENABLED=1` y `SECURE_COOKIES=1` en `.env.prod` y recrear `backend`, `celery-worker` y `celery-beat` ([deploy-oracle-vm.md](deploy-oracle-vm.md) §9). Al terminar, restablecer el reloj, quitar `DEBUG_CLOCK_ENABLED` y volver a `DEBUG=0`. Nunca en producción.

**Usar**

```bash
docker compose exec backend python manage.py debug_clock set "2026-11-13 17:35"   # hora local America/Santiago
docker compose exec backend python manage.py debug_clock show
docker compose exec backend python manage.py debug_clock reset
```

También desde la UI: Configuración → Depuración (solo superusuario y con herramientas activas). Mientras el reloj está alterado, una barra fija superior muestra «Reloj de depuración: dd-mm-aaaa HH:mm».

**Límites**

- Celery Beat sigue la hora real: las tareas programadas no se disparan por la hora falsa. Las tareas que ejecuta el worker de Celery sí corren bajo la hora falsa.
- Las APIs externas (TUU, SimpleAPI) devuelven fechas reales.
- Con el reloj habilitado, `SIMPLE_JWT["LEEWAY"]` es de 366 días, así que las sesiones sobreviven a los cambios de hora. Si aun así aparece un 401, volver a iniciar sesión.
- Los `auto_now_add` siguen el reloj falso mientras está activo.

---

## 10. CPU antigua: Next 16.1.1 fijado solo en el servidor

**Hardware:** el servidor tiene un AMD A4-3300 (2011, x86-64 v1: **sin SSE4.2 ni AVX**). El binario nativo de SWC/Turbopack de Next **≥ 16.4** (al menos 16.4.1–16.4.6) usa instrucciones que esa CPU no tiene: el proceso muere en silencio después de `Creating turbopack project` y `journalctl -k` muestra `traps: tokio-rt-worker … trap invalid opcode … in next-swc.linux-x64-musl.node`.

**Decisión (2026-11-24):** el repo usa Next 16.4.6 (16.4.1 es el mínimo con los parches de RCE críticos: GHSA-673q-mjm6-r5xr, GHSA-2464-fhr4-w9xw). **Solo el contenedor del servidor** corre Next 16.1.1, instalado en el volumen `erpgrafico_frontend_node_modules` con `--no-save` (no toca `package.json` ni el lockfile). Ese Next 16.1.1 tiene las vulnerabilidades críticas abiertas: el servidor **no debe exponerse fuera de la LAN/tailnet**.

**Se pierde** al recrear el volumen (`docker volume rm …`, `docker compose down -v`) o al correr `npm ci`/`npm install` en el contenedor. Para restaurarlo:

```bash
cd ~/ERPGrafico
docker compose run --rm --no-deps -T frontend sh -c \
  "npm install --no-save --legacy-peer-deps --no-audit --no-fund next@16.1.1 @next/swc-linux-x64-musl@16.1.1"
docker compose up -d frontend
```

**Alternativas probadas:** `next dev --webpack` con `NEXT_TEST_WASM=1` funciona en esta CPU (bindings WASM) pero la primera compilación de cada ruta tarda ~4 min; modo híbrido (`docker-compose.hybrid.yml`, frontend en la máquina local). La solución de fondo es una CPU x86-64-v2 o superior.

---

## 11. Servidor de desarrollo en Oracle (opcional, a demanda)

Segundo destino para el mismo flujo, en la VM de pruebas de Oracle (2 núcleos, 12 GB; ver [ADR-0205](../10-architecture/adr/0205-entorno-de-pruebas-en-oracle-con-imagenes-y-despliegue-por-consulta.md)).
**No reemplaza** al servidor de casa (§1): cada uno tiene su sesión Mutagen y su propio `.env.dev`.

| Dato | Valor |
|------|-------|
| Acceso SSH | alias `oracle-stg` → IP de **Tailscale** de la VM (el SSH público está cerrado por `ufw`); **Tailscale debe estar encendido en tu PC** |
| Carpeta en la VM | `/home/ubuntu/erpgrafico-dev` (espejo de Mutagen, **sin `.git`**, igual que §1) |
| Compose | proyecto `erpgrafico-dev` = `docker-compose.yml` + `docker-compose.oracle-dev.yml` |
| URL | `https://dev.imprentapyp.com` (Access: ver «Riesgo conocido», abajo). Por `http://<ip-tailscale>:8081` carga la portada, pero **el login no funciona**: el frontend llama a la API en `NEXT_PUBLIC_API_URL=https://dev.imprentapyp.com/api` |
| Sesión Mutagen | `erpgrafico-oracle` (`mutagen-oracle.yml`) |

Convive con pruebas (`erpgrafico-prod`, nginx en `:8080`): base de datos y volúmenes propios; solo nginx publica un
puerto (`8081`); el frontend de desarrollo tiene techo de 6 GB y 1,5 núcleos. **Se enciende al trabajar y se apaga al terminar**:
con él encendido quedan ~2 GB libres.

**Riesgo conocido y aceptado (2026-12-12):** `dev.imprentapyp.com` responde **200 sin Cloudflare Access**. El dev corre con `DEBUG=1` y
usuarios de demostración de clave conocida, así que quien tenga la URL puede entrar. Por eso: solo datos de demostración (nunca copias de
datos reales ni credenciales de terceros) y apagarlo al terminar (`scripts/dev-down.sh`). Los pasos de Access de esta sección son la forma
de cerrarlo.

### Puesta en marcha (una vez)

1. **Cloudflare, antes de publicar:** Zero Trust → Access → Applications → Self-hosted, hostname `dev.imprentapyp.com`, política con tu correo
   (el dev tiene `DEBUG=1` y usuarios de demostración con clave conocida: nunca sin Access). Después, en el túnel existente,
   Rutas → Aplicación publicada: `dev.imprentapyp.com` → `http://localhost:8081`.
2. **Sesión Mutagen** (en tu PC, con Tailscale encendido, desde la raíz del repo):
   ```bash
   ssh oracle-stg 'mkdir -p ~/erpgrafico-dev'
   mutagen project start -f mutagen-oracle.yml
   mutagen sync list        # erpgrafico-oracle ... Connected: Yes
   ```
3. **Encender** (en la VM): `cd ~/erpgrafico-dev && scripts/dev-up.sh`. Crea `.env.dev` con claves nuevas la primera vez y construye las imágenes;
   **la primera construcción del backend en ARM tarda 15–40 minutos**.
4. **Datos de demostración (solo la primera vez):**
   `docker compose -p erpgrafico-dev exec -e DEBUG=1 backend python manage.py setup_demo_data`.

### Uso diario

| Quiero… | Hago… |
|---|---|
| Empezar | `mutagen sync list` (Connected) y, en la VM, `scripts/dev-up.sh` |
| Comandos de aplicación | `docker compose -p erpgrafico-dev exec backend …` (igual que §6 pero con `-p erpgrafico-dev`) |
| Ver logs | `docker compose -p erpgrafico-dev logs -f frontend` |
| Terminar y liberar memoria | `scripts/dev-down.sh` (conserva datos y caché) |
| Empezar de cero | `scripts/dev-down.sh --purge` (pide confirmación) |
| Ver si pruebas sufre | `~/erp/scripts/staging-status.sh` (memoria y swap) |

### Agentes (Claude Code, Codex…) y Playwright

Desde la migración al dev de Oracle, los agentes usan **este** servidor (ver `AGENTS.md`), no el de casa:

| Necesito… | Cómo |
|---|---|
| Logs y comandos | `ssh oracle-stg 'cd ~/erpgrafico-dev && docker compose -p erpgrafico-dev logs --tail 100 backend'` (Tailscale encendido en el PC donde corre el agente) |
| Ver los cambios sin PR ni build | Ya ocurre: Mutagen copia el **checkout principal** a `~/erpgrafico-dev` en segundos y el dev corre con recarga en caliente (Next con HMR y Django con `runserver`). **Celery no recarga** (`restart celery-worker celery-beat`) y las migraciones nuevas se aplican a mano. Cambios en dependencias (`requirements`, `package.json`) piden reconstruir: `scripts/dev-up.sh` |
| Migraciones | `docker compose -p erpgrafico-dev exec backend python manage.py migrate` (y `makemigrations`: Mutagen devuelve el archivo creado a tu PC) |
| Probar con Playwright | `BASE_URL=https://dev.imprentapyp.com` + service token de Access (abajo) |

**Límite importante:** Mutagen sincroniza **una sola carpeta**, el checkout principal. Lo que un agente edita dentro de un `git worktree` **no se ve** en el dev
hasta que ese trabajo llegue al checkout principal. Para mirar en vivo lo que hace un agente, que trabaje en el checkout principal (decisión tuya, por la regla
de no compartir el checkout) o usa la PR. Un espejo de worktrees exige una sesión `one-way-replica` y no se ha implementado: con la sesión de dos vías, un destino
con archivos distintos los copia de vuelta a tu PC.

**Guardas para agentes:** en la VM `oracle-stg`, `~/erp` y el proyecto `erpgrafico-prod` son **pruebas (staging)**, no el dev; `oracle-prod` es producción. Un agente solo opera
`~/erpgrafico-dev` y el proyecto `erpgrafico-dev`.

#### Service token de Cloudflare Access (para Playwright y otros agentes sin navegador interactivo)

Con Access activo, el dev pide un código por correo, que un agente no puede recibir. Un **service token** entra por cabeceras:

1. Zero Trust → **Access → Service Auth → Create Service Token**: nombre `agentes-dev`, duración 1 año. Copia *Client ID* y *Client Secret* (el secreto se muestra una vez).
2. Zero Trust → Access → Applications → la aplicación de `dev.imprentapyp.com` → **Policies → Add a policy**: acción **Service Auth**, regla *Include → Service Token → agentes-dev*.
   **No** lo agregues a las aplicaciones de pruebas ni de producción.
3. Guárdalos **fuera del repositorio**, por ejemplo en `~/.config/erpgrafico/dev-access.env` (permisos 600):
   `CF_ACCESS_CLIENT_ID=…` y `CF_ACCESS_CLIENT_SECRET=…`. Antes de correr Playwright: `set -a; . ~/.config/erpgrafico/dev-access.env; set +a`.
4. `cd frontend && BASE_URL=https://dev.imprentapyp.com npx playwright test` (`playwright.config.ts` envía las cabeceras solo si hay token y el dominio es `*.imprentapyp.com`).
5. Si el token se filtra: revócalo en el mismo panel; el dev tiene `DEBUG=1`, así que trátalo como una llave del dev.

Comprobación rápida (con Access activo da **302** sin token y **200** con él):
```bash
curl -s -o /dev/null -w '%{http_code}\n' https://dev.imprentapyp.com/
curl -s -o /dev/null -w '%{http_code}\n' -H "CF-Access-Client-Id: $CF_ACCESS_CLIENT_ID" -H "CF-Access-Client-Secret: $CF_ACCESS_CLIENT_SECRET" https://dev.imprentapyp.com/
```
`scripts/dev-up.sh` hace la primera comprobación al encender y **avisa en rojo** si el dominio responde 200 sin Access.

### Avisos

- **Recrear contenedores a mano** (`up`, `--force-recreate`): usa siempre `--env-file .env.dev`
  (`docker compose -p erpgrafico-dev --env-file .env.dev -f docker-compose.yml -f docker-compose.oracle-dev.yml up -d …`).
  Compose **no lee `env_file` al sustituir `${VAR}`**: sin esa opción Postgres nace con la clave por defecto y el backend falla con
  `password authentication failed`. `dev-up.sh` y `dev-down.sh` ya lo hacen. Si la base nació con la clave equivocada:
  `scripts/dev-down.sh`, `docker volume rm erpgrafico-dev_postgres_data` y `scripts/dev-up.sh`.
- `dev-up.sh` espera hasta 15 min a que la API responda; si no, muestra el registro del backend y sale con error (no dice «encendido»).
- **Los `.env` no viajan por Mutagen** en este destino (`mutagen-oracle.yml` los excluye): los de tu PC apuntan al servidor de casa.
- Si el frontend se reinicia con `Memory cgroup out of memory`, aplica §8; además `dev-down.sh` y `dev-up.sh` lo recuperan.
- En ARM **no** hace falta el parche de Next 16.1.1 de §10 (eso es solo del servidor de casa).
- Si apagar el dev no basta y pruebas se resiente, el dev se separa a su propia VM (se rebalancean los núcleos de la capa gratuita).


## 12. Dev server atascado tras cada cambio (caché persistente de Turbopack)

**Síntoma (2026-12-12):** el frontend de `erpgrafico-dev` se queda «Compiling…» uno o varios minutos tras cada cambio sincronizado. Los logs muestran `Slow filesystem detected. The benchmark took 3979ms`, `Finished writing to filesystem cache in 10–13s` y `Finished filesystem cache database compaction in 10–33s`, una y otra vez.

**Causa (medida):** la VM de Oracle tiene 2 vCPU compartidas con el stack de staging, y su disco escribe ~66 MB/s con presión de CPU/IO alta. Next 16 guarda en disco la caché persistente de Turbopack en dev (`.next/dev/cache`, **3,5 GB** acumulados): tras cada cambio la escribe y la compacta, compitiendo por CPU y disco con la propia compilación. El disco además estaba al 88 %.

**Solución:** `experimental.turbopackFileSystemCacheForDev` se controla con `NEXT_DEV_FS_CACHE` (`frontend/next.config.ts`); por defecto sigue activa (desarrollo local sin cambios). En la VM se apaga con `NEXT_DEV_FS_CACHE=0` en su `.env.dev` (la plantilla `deploy/oracle-dev/env.dev.example` ya lo trae). Para aplicarlo en un servidor existente:

```bash
cd ~/erpgrafico-dev
printf '\nNEXT_DEV_FS_CACHE=0\n' >> .env.dev
docker compose -p erpgrafico-dev --env-file .env.dev stop frontend
docker run --rm -v erpgrafico-dev_next_cache:/n alpine sh -c 'rm -rf /n/* /n/.[!.]*'   # libera los ~4 GB
docker compose -p erpgrafico-dev --env-file .env.dev up -d --force-recreate frontend    # restart no relee el .env
```

**Antes / después (medido en la VM):** compactación 10–33 s tras cada cambio → ninguna; recompilación tras editar un archivo: dentro de los 12 s de la sincronización; disco 88 % → 80 %.

**Costo:** sin caché en disco, cada reinicio del contenedor compila las rutas en frío (~20–50 s la primera vez por ruta, igual que antes con la caché vaciada) y el `next-server` usa más RAM (~3,2 GiB tras visitar dos rutas, frente a ~1,2 GiB). El techo del contenedor es 6 GiB y la guardia `server-cleanup.sh ram` reinicia al 88 %; si se vuelve habitual, subir el techo o revisar `--max-old-space-size`.

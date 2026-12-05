---
layer: 30-playbooks
doc: dev-cloud-local-setup
task: "Setup hybrid dev environment (cloud + local)"
triggers: ["dev setup", "cloud setup", "local setup", "hybrid dev", "new developer"]
status: active
owner: core-team
last_review: 2026-05-21
kind: setup
preconditions:
  - Docker
  - Docker Compose
  - Python 3.12
  - Node.js 22
validation:
  - docker compose up -d
  - npm run dev
forbidden:
  - running full stack locally on low-RAM machines
---

# Dev con Cloud + Local Nativo

> **Fallback:** Este setup es para máquinas con RAM limitada que no pueden levantar el stack completo.
> El entorno canónico del proyecto es el **remote dev server** (`pato@192.168.1.86` vía Mutagen).
> Ver [remote-dev-server.md](remote-dev-server.md) primero.

Stack de desarrollo optimizado para máquinas con recursos limitados.

| Servicio | Dónde corre | Alternativa Cloud (0 RAM) | RAM Docker |
|---|---|---|---|
| PostgreSQL | Neon.tech (cloud) | - | 0 |
| Storage | Cloudflare R2 (cloud) | - | 0 |
| Redis | Docker local | **Upstash** (cloud) | 128 MB / 0 |
| Nginx | Docker local | - | 64 MB |
| Mailpit | Docker local | - | 64 MB |
| Backend Django | Nativo | **Railway** (cloud) | 0 |
| Frontend Next.js | Nativo | **Vercel** (cloud) | 0 |
| Celery worker | Nativo | **Railway** (cloud) | 0 |
| **Total Docker** | | | **~256 MB** |

> [!TIP]
> **¿Tienes hardware extra disponible?** El proyecto ya usa un [servidor de desarrollo remoto](remote-dev-server.md) (SSH + Mutagen), que es la opción recomendada: gratuita, 100% privada y descarga tu laptop. El setup híbrido de este doc es la alternativa si prefieres correr todo en tu máquina.

---

## Paso 0 — Prerrequisitos

```bash
# Python (verificar versión)
python --version   # 3.11+

# Node.js
node --version     # 18+

# Docker
docker --version
```

---

## Paso 1 — Configurar Neon.tech (PostgreSQL cloud)

1. Crear cuenta en [neon.tech](https://neon.tech) (gratuito, sin tarjeta)
2. **New Project** → nombre: `erpgrafico` → región más cercana (ej. `us-east-2`)
3. Una vez creado, ir a **Connection Details**
4. En el dropdown de conexión elegir **"Connection string"** y copiar la URL

   Tiene este formato:
   ```
   postgresql://usuario:password@ep-xxxxx-xxxx.us-east-2.aws.neon.tech/erpgrafico?sslmode=require
   ```

5. Pegar esa URL como `DATABASE_URL` en `.env.dev`

> **Nota sobre auto-suspend:** Neon suspende la DB tras 5 minutos sin actividad (free tier). La primera query tras inactividad tarda ~500ms extra. Normal en dev, no afecta el flujo.

---

## Paso 2 — Configurar Cloudflare R2 (Storage cloud)

### 2.1 Crear cuenta y buckets

1. Crear cuenta en [cloudflare.com](https://cloudflare.com) (gratuito, 10 GB/mes)
2. Ir a **R2 Object Storage** en el panel
3. Crear dos buckets:
   - `erpgrafico-media-public` → para archivos públicos (imágenes de productos, etc.)
   - `erpgrafico-media-private` → para archivos privados (documentos, comprobantes)

### 2.2 Habilitar acceso público al bucket público

1. Ir a `erpgrafico-media-public` → **Settings** → **Public Access**
2. Activar **r2.dev subdomain** → copiar la URL generada
   - Formato: `pub-XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX.r2.dev`
3. Pegar esa URL como `AWS_S3_CUSTOM_DOMAIN` en `.env.dev`

### 2.3 Obtener credenciales API

1. En R2 → **Manage R2 API tokens** → **Create API token**
2. Permisos: **Object Read & Write** → alcance: **All buckets** (o los dos buckets del proyecto)
3. Copiar `Access Key ID` y `Secret Access Key`
4. Copiar el **Account ID** (en la URL del panel o en R2 Overview)


### 2.4 Completar `.env.dev` con las credenciales R2

```env
AWS_ACCESS_KEY_ID=el_access_key_id
AWS_SECRET_ACCESS_KEY=el_secret_key
AWS_S3_ENDPOINT_URL=https://TU_ACCOUNT_ID.r2.cloudflarestorage.com
AWS_S3_CUSTOM_DOMAIN=https://pub-XXXXXXXX.r2.dev
```

---

## Paso 3 — (Opcional) Configurar Upstash (Redis cloud)

Si quieres apagar el contenedor de Redis en tu PC:

1. Crear cuenta en [upstash.com](https://upstash.com)
2. **Create Database** → name: `erpgrafico-dev` → Type: **Regional** → Select Region (ej: `us-east-1`)
3. En la pestaña **Details**, busca la sección **Redis Connect**
4. Copia la URL que empieza con `rediss://`
5. En tu `.env.dev`, reemplaza `REDIS_URL`:
   ```env
   REDIS_URL=rediss://default:tu_password@tu_endpoint.upstash.io:6379?ssl_cert_reqs=none
   ```
6. **Ya puedes apagar el contenedor local**: `docker compose stop redis`

---

## Paso 4 — Configurar `.env.dev`

Crear `.env.dev` con `cp .env.example .env.dev` y editarlo con todas las credenciales obtenidas en los pasos anteriores.

Para generar un `DJANGO_SECRET_KEY` seguro:

```bash
python -c "import secrets; print(secrets.token_hex(50))"
```

---

## Paso 5 — Levantar el stack Docker (Servicios Locales)

```bash
# Desde la raíz del proyecto
docker compose -f docker-compose.cloud-dev.yml up -d
```

Verificar que los servicios están corriendo:

```bash
docker compose -f docker-compose.cloud-dev.yml ps
```

Salida esperada:

```
NAME                STATUS    PORTS
erp-frontend-dev    running   0.0.0.0:3000->3000/tcp
erp-mailpit         running   0.0.0.0:1025->1025/tcp, 0.0.0.0:8025->8025/tcp
```

---

## Paso 6 — Configurar y levantar el backend

### 5.1 Crear y activar entorno virtual (primera vez)

```bash
cd backend
python3 -m venv venv
cd          # Linux/Mac
# venv\Scripts\activate           # Windows
pip install -r requirements.txt
```

### 5.2 Cargar variables de entorno

En **cada nueva terminal** donde corras el backend:

```bash
# Desde la raíz del proyecto
set -a && source .env.dev && set +a
cd backend
source venv/bin/activate
```

> En Windows PowerShell usar: `Get-Content ..\.env.dev | ForEach-Object { $env:$(($_ -split '=')[0]) = ($_ -split '=',2)[1] }`

### 5.3 Ejecutar migraciones (primera vez o tras nuevas migraciones)

```bash
python manage.py migrate
```

Las migraciones corren directamente sobre la DB de Neon.tech — mismo comando de siempre.

### 5.4 Cargar datos de demo (opcional, primera vez)

```bash
python manage.py setup_demo_data
```

### 5.5 Arrancar el servidor

```bash
python manage.py runserver 0.0.0.0:8100
```

Django estará disponible en:
- API: `http://localhost:8100/api/`
- Admin: `http://localhost:8100/admin/`
- Via Nginx: `http://localhost/api/` y `http://localhost/admin/`

#### **Alternativa Cloud: Railway (0 RAM local - Sin Tarjeta)**
Railway es ideal para desarrollo porque te regalan crédito inicial sin pedir tarjeta y detecta Docker automáticamente.

**1. Desplegar el Backend:**
1. Crea cuenta en [railway.app](https://railway.app) (con GitHub).
2. Haz clic en **+ New Project** → **Deploy from GitHub repo**.
3. Selecciona tu repositorio.
4. En **Settings** del servicio:
   - **Root Directory**: `/backend`
   - **Custom Deploy Command**: (opcional, suele detectar el Dockerfile solo).
5. En **Variables**, haz clic en **Raw Editor** y pega el contenido de tu `.env.dev`.
6. En **Settings** → **Networking**, haz clic en **Generate Domain** para obtener tu URL de API.

**2. Ejecutar Migraciones:**
1. En Railway, haz clic en tu servicio de Backend.
2. Ve a la pestaña **View Logs**.
3. Haz clic en la opción **Terminal** o usa el botón **+ New Service** → **Empty Service** para correr comandos temporales. 
   *(Nota: Railway también permite correr migraciones automáticamente en cada deploy si lo pones en el `start.sh`)*.

---

## Paso 7 — Levantar el frontend

En este setup Cloud Dev, el frontend ya está configurado en el `docker-compose.cloud-dev.yml` (Paso 5). 

- El código local se monta vía volúmenes.
- Los cambios en el código disparan el Hot Reload (HMR) automáticamente dentro del contenedor.
- Puedes ver los logs con: `docker compose -f docker-compose.cloud-dev.yml logs -f frontend`.

Frontend disponible en:
- Directo: `http://localhost:3000`

> [!NOTE]
> Si prefieres correrlo nativo (sin Docker), simplemente detén el contenedor (`docker compose stop frontend`) y corre `npm run dev` en la carpeta `frontend`.

#### **Alternativa Cloud: GitHub Codespaces (0 RAM local - Hot Reload Nativo)**
Si no quieres consumir recursos de tu PC compilando Next.js, puedes mudar el entorno de desarrollo del frontend a la nube con Codespaces. 

**Flujo paso a paso:**
1. Ve a tu repositorio en GitHub.
2. Haz clic en el botón verde **Code** → pestaña **Codespaces** → **Create codespace**.
3. **Crucial para usar Antigravity:** Abre tu **VS Code local** en tu computadora e instala la extensión **"GitHub Codespaces"**.
4. Haz clic en el ícono verde `><` en la esquina inferior izquierda de tu VS Code local y selecciona **"Connect to Codespace"**. Elige el que acabas de crear.
5. Al conectarte de esta forma, la interfaz de tu editor está en tu PC, pero **los archivos, la terminal y Antigravity se ejecutan en la nube**.
6. Abre la terminal integrada en VS Code (que ahora está conectada al Codespace) y levanta el entorno:
   ```bash
   cd frontend
   npm install
   # Asegúrate de crear tu archivo .env local apuntando al backend correcto (ej: el de Railway)
   npm run dev
   ```
7. Codespaces detectará automáticamente que el puerto `3000` está en uso y creará un túnel seguro. Te dará un botón para abrir la previsualización en tu navegador.
8. Como Antigravity está editando los archivos directamente en el disco duro del Codespace (donde corre el servidor), **el Hot Reload funcionará al instante al guardar**, igual que si estuviera en tu PC.

---

## Paso 8 — Celery (solo cuando se necesite)

Celery **no corre siempre** en este setup. Solo levantarlo al trabajar en features que usan tareas async.

En una **nueva terminal** (con las vars de entorno cargadas):

```bash
set -a && source .env.dev && set +a
cd backend
source venv/bin/activate

# Worker — ejecuta tareas async
celery -A config worker -l INFO

# Beat — ejecuta tareas programadas (en otra terminal si es necesario)
celery -A config beat -l INFO
```

#### **Alternativa Cloud: Railway (0 RAM local)**
Si no quieres correr Celery en tu PC, puedes usar la misma cuenta de Railway:

1. En tu proyecto de Railway, haz clic en **+ New** → **GitHub Repo**.
2. Selecciona el mismo repositorio.
3. En **Settings** de este nuevo servicio (cámbiale el nombre a `celery-worker`):
   - **Root Directory**: `/backend`
   - **Custom Deploy Command**: `celery -A config worker -l INFO --concurrency=2`
4. Asegúrate de que las **Variables** sean las mismas que el Backend.
5. ¡Listo! Tendrás el worker procesando tareas en la nube.

---

## Paso 9 — Hacer una nueva migración

El flujo es idéntico al setup anterior — Django no sabe que la DB está en Neon:

```bash
# Terminal con vars cargadas y venv activo
python manage.py makemigrations nombre_app
python manage.py migrate
```

La migración se aplica sobre la DB de Neon. No hay pasos extra.

---

## Paso 10 — Exposición Externa Persistente (Cloudflare Tunnel)

Para que tu localhost sea accesible desde internet con una URL fija (ej: `erp.tudominio.com`) y que el túnel se inicie automáticamente al encender el PC.

### 10.1 Configuración Inicial (Solo una vez)

1.  **Login en Cloudflare**:
    ```bash
    cloudflared tunnel login
    ```
2.  **Crear el túnel**:
    ```bash
    cloudflared tunnel create erpgrafico-dev
    ```
    *Copia la ID generada (ej: `8a7b...`).*

3.  **Vincular a tu dominio**:
    ```bash
    cloudflared tunnel route dns erpgrafico-dev erp.tudominio.com
    ```

### 10.2 Configuración del Túnel (`config.yml`)

Crea un archivo de configuración para el túnel (usualmente en `~/.cloudflared/config.yml`):

```yaml
tunnel: <TU_ID_DE_TUNEL>
credentials-file: /home/usuario/.cloudflared/<TU_ID_DE_TUNEL>.json

ingress:
  - hostname: erp.tudominio.com
    service: http://localhost:3000
  - service: http_status:404
```

### 10.3 Instalación como Servicio del Sistema (Persistencia al boot)

Para que el túnel arranque solo al encender el PC sin abrir terminales:

```bash
# Instalar el servicio (usa el archivo config.yml creado arriba)
sudo cloudflared service install

# Iniciar y habilitar
sudo systemctl start cloudflared
sudo systemctl enable cloudflared
```

### 10.4 Actualización Única en Railway

Como tu URL ahora es fija, solo debes configurar esto una vez en Railway:
1.  `ALLOWED_HOSTS`: Agrega `erp.tudominio.com`.
2.  `CSRF_TRUSTED_ORIGINS`: Agrega `https://erp.tudominio.com`.



### 10.5 Levantar tunnel local

cloudflared tunnel run [nombre del tunnel]

---

## Referencias de URLs en dev

| URL | Qué es |
|---|---|
| `http://localhost` | Entrada principal (via Nginx) |
| `http://localhost/api/` | API Django |
| `http://localhost/admin/` | Django Admin |
| `http://localhost:3000` | Frontend directo (sin Nginx) |
| `http://localhost:8100` | Backend directo (sin Nginx) |
| `http://localhost:8025` | Mailpit — bandeja de emails capturados |
| `https://console.neon.tech` | Panel DB cloud |
| `https://dash.cloudflare.com` | Panel R2 cloud |

---

## Apagar el stack

```bash
# Detener Docker (redis, nginx, mailpit)
docker compose -f docker-compose.cloud-dev.yml down

# Los procesos nativos (Django, Next.js, Celery) se detienen con Ctrl+C
```

---

## Troubleshooting

**`connection refused` al conectar con Neon**
- Verificar que `DATABASE_URL` en `.env.dev` tenga `?sslmode=require` al final
- La primera query tras 5 min de inactividad tarda ~500ms — no es un error

**`NoSuchBucket` o `SignatureDoesNotMatch` en R2**
- Verificar `AWS_S3_ENDPOINT_URL` incluye el Account ID correcto
- Verificar que `AWS_S3_REGION_NAME=auto` (R2 no acepta regiones reales)
- Los buckets deben existir en R2 antes de usarlos

**Emails no aparecen en Mailpit**
- Verificar que Mailpit está corriendo: `docker compose -f docker-compose.cloud-dev.yml ps`
- Verificar que las vars de email están cargadas: `echo $EMAIL_HOST` → debe mostrar `localhost`
- La UI de Mailpit es `http://localhost:8025`, no `localhost:1025` (ese es solo el SMTP)

**Nginx retorna 502 Bad Gateway**
- El backend o frontend nativos no están corriendo
- Verificar que Django responde en `http://localhost:8100`
- Verificar que Next.js responde en `http://localhost:3000`

**`redis.exceptions.ConnectionError`**
- Redis no está corriendo: `docker compose -f docker-compose.cloud-dev.yml up -d redis`

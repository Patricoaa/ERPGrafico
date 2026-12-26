---
layer: 30-playbooks
doc: deploy-oracle-vm
task: "Crear y operar el entorno de pruebas (VM en Oracle Cloud Always Free) con despliegue automático"
triggers: ["staging", "entorno de pruebas", "oracle", "vm de pruebas", "cloudflare tunnel", "cloudflare access", "despliegue automático", "autodeploy", "ghcr", "STG_API_URL", "nuevo servidor", "stg"]
preconditions: [ci-cd, backup-and-restore-postgres]
validation:
  - "https://stg.<dominio> pide el código de Cloudflare Access y luego muestra el login"
  - "systemctl list-timers erp-autodeploy.timer muestra la próxima ejecución"
  - "POST /api/token/ con datos vacíos responde 400 (el backend vive)"
forbidden:
  - exponer la instancia sin Cloudflare Access mientras existan usuarios de demostración (clave 111111)
  - abrir puertos en la consola de Oracle (el túnel es saliente)
  - pegar el token del túnel en chats, tickets o el historial del shell
  - copiar el .env.prod de otro entorno
status: active
owner: core-team
last_review: 2026-12-10
kind: setup
---

# Entorno de pruebas en Oracle Cloud (VM + Cloudflare + despliegue automático)

Una VM gratuita de Oracle (ARM) que ejecuta el stack de `docker-compose.prod.yml` con **imágenes ya construidas**
por GitHub, detrás de un túnel de Cloudflare protegido con Access. Se actualiza sola tras cada merge a `master`.

> **No es producción.** Producción aún no existe. Este documento cubre el entorno de **pruebas**; la VM de producción
> repetirá los mismos pasos con un despliegue deliberado (aprobación manual), una réplica de Postgres en casa y respaldos
> nocturnos ([backup-and-restore-postgres.md](backup-and-restore-postgres.md), [disaster-recovery-pyme.md](disaster-recovery-pyme.md)).
> **No sustituye al dev server** ([remote-dev-server.md](remote-dev-server.md)): allí se programa con Mutagen y recarga en
> caliente; aquí se ve lo ya mergeado, compilado como en producción.

## 1. Cómo encaja todo

```
merge a master ──► GitHub Actions (images.yml) ──► GHCR: erp-backend:sha-xxxxxxx
                                                        erp-frontend:sha-xxxxxxx-stg
                                                                 │ (la VM consulta cada 5 min)
usuario ──► Cloudflare (DNS + Access) ──túnel saliente──► VM Oracle
                                                          ├─ cloudflared (contenedor suelto)
                                                          ├─ nginx :8080 → frontend / backend
                                                          ├─ Postgres, Redis, Celery
                                                          └─ timer erp-autodeploy (cada 5 min)
```

- Ningún puerto abierto hacia internet: el túnel lo inicia la VM. GitHub nunca entra a la VM.
- El **frontend es por entorno**: `NEXT_PUBLIC_API_URL` se graba al construirlo (variable del repo `STG_API_URL`).
- Ver [ci-cd.md](../40-quality/ci-cd.md#imágenes-y-despliegue-de-pruebas-githubworkflowsimagesyml) para los workflows y scripts.

## 2. Qué es manual y qué no

| Paso | Cómo |
|---|---|
| Cuenta de Oracle, VM, llave SSH | Manual (panel de Oracle) |
| Zero Trust, Access, túnel, ruta DNS | Manual (panel de Cloudflare) |
| Variable `STG_API_URL` | Manual (un comando de `gh`) |
| Docker, swap, Tailscale, firewall | Comandos de este documento |
| `.env.prod` y `.env` | Comandos de este documento (claves aleatorias) |
| Despliegues posteriores | **Automático** (timer) |

## 3. Requisitos

- Dominio gestionado en Cloudflare (DNS gratis).
- Cuenta de Oracle Cloud; **la región de origen no se puede cambiar**: elige una con ARM disponible.
- Cuenta de Tailscale (gratis) y, opcional, Healthchecks.io.
- Acceso de escritura al repo (para crear una variable de Actions).
- Las imágenes ya publicadas: pestaña *Actions → Build Images* con un run verde en `master`.

## 4. Oracle: cuenta y VM

1. Pasa la cuenta a **Pay As You Go** (lo que está dentro del límite gratuito no se cobra; evita que Oracle apague VMs
   con poco uso). Crea un presupuesto de USD 1 con alerta por correo (*Billing → Budgets*).
2. *Compute → Create instance*: imagen **Ubuntu 24.04 aarch64**, forma **VM.Standard.A1.Flex**.
   Pruebas: 1 núcleo, 6 GB, disco 50 GB. Descarga la llave privada que genera el asistente.
3. Si dice *Out of capacity*: reintenta en otro dominio de disponibilidad u otra hora.
4. Conexión:
   ```bash
   mv ~/Descargas/ssh-key-*.key ~/.ssh/oracle-erp.key && chmod 600 ~/.ssh/oracle-erp.key
   ```
   Agrega a `~/.ssh/config`:
   ```
   Host oracle-stg
       HostName <IP pública>
       User ubuntu
       IdentityFile ~/.ssh/oracle-erp.key
       IdentitiesOnly yes
   ```
   `ssh oracle-stg`

## 5. VM: sistema base

> **Camino rápido.** Las secciones 5, 6, 7 y 10 (y el conector de la sección 8, paso 4) las hace un solo script. Descárgalo, léelo
> (instala paquetes como root) y ejecútalo en la VM con un usuario normal:
> ```bash
> curl -fsSL https://raw.githubusercontent.com/Patricoaa/ERPGrafico/master/scripts/bootstrap-vm.sh -o bootstrap-vm.sh
> less bootstrap-vm.sh
> bash bootstrap-vm.sh --env stg --domain stg.tudominio.cl --demo --tailscale-up
> ```
> Instala Docker, swap y Tailscale, baja de GitHub el compose y los scripts, crea `.env.prod` con claves nuevas (nunca sobrescribe uno
> existente), despliega la última versión con imagen, siembra datos de demostración (`--demo`), pide el token del túnel sin dejarlo en el
> historial e instala el timer. Es repetible; `--dry-run` muestra qué haría y `--skip a,b` omite pasos (`--help` los lista).
> **No** activa el firewall salvo con `--ufw` (un firewall mal puesto te deja fuera) y **no** hace lo que está en paneles de terceros:
> Access, la ruta del túnel y la variable `STG_API_URL` (secciones 8 y 9). Al terminar imprime esa lista. Para producción: `--env prod` (sección 15).
> Las secciones siguientes describen lo que el script hace por dentro, por si hay que hacerlo a mano o depurarlo.


```bash
sudo apt update && sudo apt -y upgrade
sudo apt -y install ufw unattended-upgrades ca-certificates curl rsync
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER

sudo fallocate -l 4G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up --ssh
```

Sal (`exit`) y entra de nuevo: el grupo `docker` solo se aplica en una sesión nueva. Comprueba `docker ps`.
Cuando entres también por la IP de Tailscale, cierra el puerto 22 en la consola de Oracle y activa el firewall:
```bash
sudo ufw default deny incoming && sudo ufw allow in on tailscale0 && sudo ufw enable
```

## 6. VM: archivos y configuración

**Enviar los archivos** desde tu PC (el repo es privado y la VM no tiene git):
```bash
cd <carpeta del repo>
rsync -az --info=progress2 \
  --exclude='.git' --exclude='node_modules' --exclude='.next' --exclude='venv' --exclude='.venv' \
  --exclude='__pycache__' --exclude='graphify-out' --exclude='rust_ext/target' \
  --exclude='backend/media' --exclude='docs/99-archive' \
  --exclude='.env.dev' --exclude='.env.devcloud' --exclude='.env.prod' \
  ./ oracle-stg:~/erp/
```

**Crear `.env.prod` y `.env`** en la VM (claves nuevas, nunca las de otro entorno). Cambia `DOMAIN`:
```bash
cd ~/erp
DOMAIN=stg.tudominio.cl
SECRET=$(python3 -c "import secrets; print(secrets.token_hex(50))")
DBPASS=$(python3 -c "import secrets; print(secrets.token_hex(16))")

cat > .env.prod <<EOF
DEBUG=0
SECRET_KEY=$SECRET
POSTGRES_DB=erpgrafico
POSTGRES_USER=postgres
POSTGRES_PASSWORD=$DBPASS
DATABASE_URL=postgres://postgres:$DBPASS@db:5432/erpgrafico
REDIS_URL=redis://redis:6379
ALLOWED_HOSTS=localhost,127.0.0.1,backend,$DOMAIN
CSRF_TRUSTED_ORIGINS=http://localhost:8080,https://$DOMAIN
CORS_ALLOWED_ORIGINS=http://localhost:8080,https://$DOMAIN
USE_S3=False
EMAIL_BACKEND=django.core.mail.backends.console.EmailBackend
DEFAULT_FROM_EMAIL=noreply@erpgrafico.local
EOF
chmod 600 .env.prod
```
`POSTGRES_*` y `DATABASE_URL` salen del mismo `.env.prod`, así que son coherentes. (`deploy-staging.sh` crea además un
`.env` con `ERP_TAG`/`ERP_ENV`; no hay que escribirlo a mano.)
**Guarda una copia de `.env.prod` en el gestor de contraseñas**: perder la VM sin ella obliga a recrear las claves.
Detalles de cada variable: `.env.example`.

## 7. VM: primer despliegue (con imágenes)

El SHA es la etiqueta del último build verde en `master` (`sha-` + 7 caracteres del commit; lo ves en *Actions → Build Images*
o con `gh run list --workflow images.yml`).
```bash
cd ~/erp && chmod +x scripts/*.sh
./scripts/deploy-staging.sh sha-XXXXXXX
```
Descarga las imágenes, levanta el stack (las migraciones corren solas), reinicia nginx y espera a la API (la primera vez aplica todas las migraciones y puede tardar más de 5 minutos). Termina con `OK`.

**Archivos subidos** (`USE_S3=False`): quedan en el volumen `erpgrafico-prod_media_data`, que sobrevive a los despliegues y
que `down -v` borra. nginx los sirve en `/media/` **sin autenticación**, incluidos cartolas y adjuntos, así que Access (sección 8)
debe estar activo. El respaldo de la base no los incluye.

**Alternativa sin imágenes** (lenta: 15–40 min en 1 núcleo, puede quedarse sin memoria):
`docker compose -f docker-compose.prod.yml -p erpgrafico-prod up -d --build`.

**Datos de demostración** (solo en pruebas): el comando exige `DEBUG`, que no se activa en el servidor; se pasa solo a ese proceso:
```bash
docker compose -f docker-compose.prod.yml -p erpgrafico-prod exec -e DEBUG=1 backend python manage.py setup_demo_data
```
Con `--with-transactions` (o `DEMO_WITH_TRANSACTIONS=1`) también crea operaciones: pedidos, facturas, cobros, OT, compras y una caja POS.
Crea usuarios (`admin`, `gerente`, `ventas`, …) con la clave **`111111`**. Por eso **Access (sección 8) va antes de publicar**.

Prueba por túnel SSH: `ssh -L 8080:localhost:8080 oracle-stg` y abre `http://localhost:8080`.

## 8. Cloudflare: Access y túnel (orden importa)

Las etiquetas son las del panel en español a diciembre de 2026 y pueden cambiar.

1. **Zero Trust** (https://one.dash.cloudflare.com): crea la organización, plan **Free**. Puede pedir un medio de pago aunque no cobre.
2. **Access primero**: *Access → Applications → Add → Self-hosted*; hostname `stg` + tu dominio; política **Allow** → regla
   **Emails** con el correo exacto de quien entrará. Comprueba en *Settings → Authentication* que *One-time PIN* esté activo.
3. **Túnel**: *Networks → Tunnels → Create → Cloudflared*, nombre `erp-stg`, entorno **Docker**. Copia solo el **token** (empieza por `eyJ`).
4. **Conector en la VM**, sin dejar el token en el historial:
   ```bash
   read -rsp "Token: " TUNNEL_TOKEN; echo
   echo "empieza por: ${TUNNEL_TOKEN:0:3}   largo: ${#TUNNEL_TOKEN}"   # eyJ y varios cientos
   docker run -d --name cloudflared --restart unless-stopped --network host \
     -e TUNNEL_TOKEN="$TUNNEL_TOKEN" \
     cloudflare/cloudflared:latest tunnel --no-autoupdate run
   unset TUNNEL_TOKEN
   docker logs --tail 10 cloudflared      # debe verse «Registered tunnel connection»
   ```
   El túnel debe pasar a **Healthy** en el panel.
5. **Ruta**: en el túnel, pestaña **Rutas → Agregar ruta → Aplicación publicada**: subdominio `stg`, dominio el tuyo,
   servicio **`http://localhost:8080`** (con `http://`; `https://` no sirve, nginx habla HTTP). Cloudflare crea el DNS solo.
6. Abre `https://stg.tudominio.cl` en incógnito: debe aparecer la pantalla de **Access**. Si ves el login del ERP directamente,
   **detente y quita la ruta**: la política no quedó aplicada.

## 9. GitHub: `STG_API_URL` y reconstruir el frontend

El frontend lleva la API grabada: sin esto el navegador llama a `localhost:8080` de **tu propio PC** y el login no entra.
```bash
gh variable set STG_API_URL --body "https://stg.tudominio.cl/api"
gh workflow run images.yml --ref master          # o Actions → Build Images → Run workflow
```
Espera el run verde y despliega a mano **una vez** (el SHA es el mismo y el timer lo vería «al día»):
```bash
cd ~/erp && ./scripts/deploy-staging.sh sha-XXXXXXX
```
Desde ahora cada build usa la URL correcta.

Si cambiaste `.env.prod` después de levantar, recrea los contenedores (Compose no lo detecta solo):
```bash
docker compose -f docker-compose.prod.yml -p erpgrafico-prod up -d --force-recreate backend celery-worker celery-beat
docker compose -f docker-compose.prod.yml -p erpgrafico-prod restart nginx
```

## 10. VM: despliegue automático

```bash
cd ~/erp
DRY_RUN=1 ./scripts/staging-autodeploy.sh        # debe decir «al día (sha-...)»
sudo cp deploy/systemd/erp-autodeploy.service deploy/systemd/erp-autodeploy.timer /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now erp-autodeploy.timer
systemctl list-timers erp-autodeploy.timer
journalctl -u erp-autodeploy.service -n 30 --no-pager
```
Las unidades suponen el usuario `ubuntu` y `/home/ubuntu/erp`. Más detalle en [ci-cd.md](../40-quality/ci-cd.md#despliegue-automático-de-pruebas-pull).

## 11. Verificación final

- [ ] `https://stg.<dominio>` en incógnito pide el código de Access y después muestra el login.
- [ ] Entras con un usuario de demostración; hay datos.
- [ ] `docker stats --no-stream` y `free -h` con la app en uso (anota la memoria por contenedor).
- [ ] Reiniciaste la VM (`sudo reboot`) y todo volvió solo; si da 502, `restart nginx`.
- [ ] `systemctl list-timers` muestra la próxima ejecución y el log dice «al día».

## 12. Estado y avisos

### Una pantalla con todo

En la VM: `~/erp/scripts/staging-status.sh`. Solo lee. Muestra la versión desplegada frente a la disponible en GitHub, el timer, los
siete contenedores, la API, el túnel, memoria y disco, y termina con código 0 (todo en orden) o 1 (algún ✗). Los `!` son avisos que
no cuentan como problema. El autodespliegue mantiene este script actualizado en la VM.

### Comandos sueltos

| Quiero saber… | Comando (en la VM, carpeta `~/erp`) |
|---|---|
| Qué versión está desplegada | `grep ERP_TAG .env` |
| Si el autodespliegue vive y cuándo vuelve a mirar | `systemctl list-timers erp-autodeploy.timer` |
| Historial de despliegues y errores | `journalctl -u erp-autodeploy.service -n 50 --no-pager` (`-f` para seguirlo en vivo) |
| Si está pausado o hay una versión fallida | `ls ~/.erp-deploy/` y `cat ~/.erp-deploy/failed` |
| Forzar la revisión sin esperar los 5 minutos | `sudo systemctl start erp-autodeploy.service` |
| Estado de los contenedores | `docker compose -f docker-compose.prod.yml -p erpgrafico-prod ps` |
| Si la API responde | `curl -s -o /dev/null -w '%{http_code}\n' -X POST localhost:8080/api/token/ -H 'Content-Type: application/json' -d '{}'` (400 = vivo; 502 = reiniciar nginx) |
| Si el túnel está conectado | `docker ps --filter name=cloudflared` y `docker logs --tail 20 cloudflared` |
| Memoria, CPU y disco | `free -h`, `docker stats --no-stream`, `df -h /` |

Desde tu PC: `gh run list --workflow images.yml --limit 3` (el primer SHA exitoso es lo que la VM debería tener) y
`gh pr checks <número>`.

### Paneles

- **GitHub → Actions → Build Images**: si el build de cada merge terminó; si falla, la VM no recibe versión nueva. **Packages**: las etiquetas en GHCR.
- **Cloudflare Zero Trust → Networks → Tunnels**: el túnel debe estar *Healthy*; si dice *Down*, los usuarios ven el error 1033.
  **Logs → Access**: quién intentó entrar y si se le denegó (el nombre del menú puede variar).
- **Consola de Oracle → Compute → la instancia**: estado, CPU y memoria. **Billing → Budgets**: el presupuesto de USD 1 y sus alertas.

### Avisos por correo con Healthchecks.io (gratis)

Sin esto, un despliegue fallido o una VM caída solo se ven si miras. `staging-autodeploy.sh` ya sabe avisar: pinga cada vez que revisa
(al día o desplegado) y pinga `/fail` cuando un despliegue falla. Healthchecks escribe si falta un ping o llega un `/fail`.

1. En https://healthchecks.io crea una cuenta y un check: nombre `erp-pruebas`, **Period 5 minutes**, **Grace Time 15 minutes**
   (el timer corre cada 5 min y un despliegue con migraciones puede tardar). En *Integrations* confirma que el correo está activo.
2. Copia la **ping URL** del check (`https://hc-ping.com/<uuid>`); es un secreto: quien la tenga puede enviar pings.
3. En la VM:
   ```bash
   echo 'HEALTHCHECK_URL=https://hc-ping.com/<uuid>' > ~/.erp-deploy.env && chmod 600 ~/.erp-deploy.env
   sudo systemctl start erp-autodeploy.service     # envía el primer ping
   ~/erp/scripts/staging-status.sh | tail -6       # «Healthchecks.io configurado»
   ```
4. Comprueba en la web del check que pasó a **Up**. Para probar el aviso de fallo, `curl -fsS https://hc-ping.com/<uuid>/fail` y espera el correo;
   después otro ping normal lo deja en verde.

#### Latido de producción

Producción no tiene timer de despliegue, así que tiene su propio **latido**: `erp-heartbeat.timer` ejecuta cada 5 minutos `scripts/erp-heartbeat.sh`, que comprueba que
la API responde (el login contesta 400 a una petición vacía) y que los 7 contenedores están en marcha. Si todo está bien envía el ping; si algo falla envía `/fail`
con el motivo («contenedor detenido: celery-worker»); si la VM cae o el timer muere, el ping simplemente no llega y Healthchecks avisa al vencer el margen.

1. En Healthchecks crea un check **distinto** al de pruebas: nombre `erp-produccion`, **Period 5 minutes**, **Grace Time 15 minutes**. Copia su ping URL.
2. En la VM de producción:
   ```bash
   echo 'HEALTHCHECK_URL=https://hc-ping.com/<uuid-de-produccion>' > ~/.erp-deploy.env && chmod 600 ~/.erp-deploy.env
   cd ~/erp/scripts && for f in erp-heartbeat.sh staging-status.sh; do curl -fsSLO https://raw.githubusercontent.com/Patricoaa/ERPGrafico/master/scripts/$f; done; chmod +x *.sh
   mkdir -p ~/erp/deploy/systemd && cd ~/erp/deploy/systemd && for f in erp-heartbeat.service erp-heartbeat.timer; do curl -fsSLO https://raw.githubusercontent.com/Patricoaa/ERPGrafico/master/deploy/systemd/$f; done
   ~/erp/scripts/erp-heartbeat.sh install          # instala y activa el timer
   ~/erp/scripts/staging-status.sh | tail -8       # «latido a Healthchecks.io cada 5 min»
   ```
3. En la web del check debe pasar a **Up** en unos minutos. Prueba el aviso: `docker stop erpgrafico-prod-celery-worker-1`, espera el correo del `/fail` (máx. 5 min) y
   `docker start erpgrafico-prod-celery-worker-1`.

El latido ve la VM por dentro: **no** detecta un túnel de Cloudflare caído ni un fallo de DNS o certificado. Eso lo cubre el monitor externo (§15b).
5. Añade un monitor de disponibilidad externo (UptimeRobot, gratis) sobre la dirección pública. Detrás de Cloudflare Access solo
   verá la pantalla de acceso (HTTP 200/302), lo que sirve para saber que el túnel vive pero no que la API responda; eso lo cubre el check anterior.
   `/api/healthz/` no existe en este backend (da 404).

> **Acceso por SSH:** con `ufw` activo (paso `firewall` de `bootstrap-vm.sh`) el puerto 22 público está cerrado y solo se entra por
> Tailscale. Pon la IP `100.x` de la VM en `HostName` de tu alias `oracle-stg` y mantén Tailscale encendido en tu PC. Si te quedas fuera,
> la consola de Oracle tiene una conexión de consola (Compute → instancia → Resources) como último recurso.
> La VM puede alojar además un servidor de desarrollo a demanda: [remote-dev-server.md §11](remote-dev-server.md).

## 13. Operación diaria

**Atajos de la VM.** Al entrar por SSH aparece una pista; escribe `erp` para ver la lista de comandos útiles (`erp-status`, `erp-logs`,
`erp-manage createsuperuser`, `erp-psql`, `erp-restart nginx`, `erp-deploy sha-…`…). El `bootstrap-vm.sh` los instala; en una VM que ya existe:
`curl -fsSL https://raw.githubusercontent.com/Patricoaa/ERPGrafico/master/scripts/{erp-shell,install-shell}.sh` a `~/erp/scripts/` y
`bash ~/erp/scripts/install-shell.sh`. Para quitarlos: `bash ~/erp/scripts/install-shell.sh --remove`. La lista cambia según sea pruebas o producción.

**Disco.** `deploy-staging.sh` ejecuta `scripts/erp-cleanup.sh` antes de descargar cada versión: borra las imágenes antiguas del ERP
y la caché de construcción, y conserva la que corre y la que llega. A mano: `erp-cleanup` (pide confirmación) o
`bash ~/erp/scripts/erp-cleanup.sh`. No toca volúmenes ni imágenes de otros proyectos. Volver a una versión borrada la descarga de nuevo.

| Quiero… | Hago… |
|---|---|
| Liberar disco | `erp-cleanup` |
| Ver qué versión corre | `grep ERP_TAG ~/erp/.env` |
| Pausar el autodespliegue | `touch ~/.erp-deploy/pause` (y `rm` para reanudar) |
| Volver a una versión anterior | `touch ~/.erp-deploy/pause` y `./scripts/deploy-staging.sh sha-ANTERIOR` |
| Reintentar una versión que falló | `rm ~/.erp-deploy/failed` |
| Ver los despliegues | `journalctl -u erp-autodeploy.service -n 50 --no-pager` |
| Ver logs de un servicio | `docker compose -f docker-compose.prod.yml -p erpgrafico-prod logs --tail=100 backend` |
| Cambiar una variable del backend | Editar `.env.prod` y recrear (sección 9) |

## 14. Solución de problemas

| Síntoma | Causa | Solución |
|---|---|---|
| `Permission denied (publickey)` al entrar por SSH | SSH no usa la llave descargada, o permisos abiertos | `ssh -i ~/.ssh/oracle-erp.key ubuntu@IP`; `chmod 600` a la llave; el usuario es `ubuntu` |
| `rsync: command not found` (viene de la VM) | La imagen no trae rsync | `sudo apt -y install rsync` en la VM |
| `permission denied ... docker.sock` | El grupo `docker` no se aplicó a la sesión | `exit` y volver a entrar |
| Backend se detiene tras ~2 min con `ERROR: database not reachable` | El mensaje trae el motivo real. Típico: la clave de `DATABASE_URL` no coincide con la de `POSTGRES_PASSWORD` con que se creó el volumen | Alinear ambas en `.env.prod`; si la base está vacía, `docker compose ... down -v` y `up -d` (**borra los datos**) |
| Cloudflare muestra «Bad gateway 502» y `docker logs cloudflared` dice `tls: first record does not look like a TLS handshake` | La ruta del túnel apunta a `https://localhost:8080` y nginx habla `http` | En Cloudflare: Túnel → Rutas → el servicio debe ser exactamente `http://localhost:8080` |
| `sg: command not found` al ejecutar `bootstrap-vm.sh` | Ubuntu 26.04 no trae `sg` (corregido en el script) | Actualiza el script, o `exit` y entra de nuevo por SSH para que el grupo `docker` aplique |
| Las imágenes de productos o el logo no cargan; la URL apunta a `….r2.cloudflarestorage.com/…-public-prod/…` (HTTP 400) | Falta el dominio público del bucket | «Dominio de media pública» (§15): `AWS_S3_PUBLIC_CUSTOM_DOMAIN` |
| En staging, el logo o las imágenes dan HTTP 400 en `/_next/image?url=…/media/…` («isn't a valid image») | El optimizador de Next pide la imagen sin sesión y Cloudflare Access le responde con el login | La imagen `-stg` debe construirse con `NEXT_IMAGE_UNOPTIMIZED=1` (`images.yml`); es un argumento de build, en `.env.prod` no tiene efecto |
| `ImproperlyConfigured: SECRET_KEY ...` | Se usó `DJANGO_SECRET_KEY` | La variable se llama `SECRET_KEY`; recrear backend y Celery |
| 502 de nginx tras recrear el backend | nginx conserva la IP vieja | `docker compose ... restart nginx` (`deploy-staging.sh` ya lo hace) |
| `setup_demo_data solo se ejecuta en desarrollo` | Protección del comando | `exec -e DEBUG=1 backend ...` (sección 7) |
| `/api/healthz/` da 404 | La ruta no existe en este backend | Probar `POST /api/token/` con `{}`: **400 = vivo** |
| Ves el login pero no entra | Frontend construido con `localhost:8080/api` | Sección 9; confirma en F12 → Red la URL de la petición `token` |
| El código de Access no llega | El correo no coincide con la política, o falta *One-time PIN*, o está en spam | Revisar política y *Settings → Authentication*; no pedir códigos en ráfaga |
| Cloudflare **1033** | El nombre apunta a un túnel desconectado o a otro túnel | Túnel *Healthy*; ruta en la pestaña **Rutas**; el CNAME `stg` debe apuntar al ID de este túnel |
| `cloudflared` en `Restarting` y logs con texto de ayuda | Token vacío o cortado | `docker rm -f cloudflared` y repetir el paso 4 de la sección 8 |
| Ruta rechazada: «Formato de URL de servicio no válido» | Falta el protocolo | Escribir `http://localhost:8080` |
| Rebuild del mismo SHA no se despliega | El timer ve la misma etiqueta | `./scripts/deploy-staging.sh sha-XXXXXXX` a mano |
| Build en la VM termina en `Killed` / 137 | Sin memoria | Usar imágenes (sección 7) o ampliar el swap |

## 15. Producción

Producción es **otra VM** con el mismo script y las mismas imágenes de backend, con estas diferencias (ADR-0205, enmienda):

| | Pruebas | Producción |
|---|---|---|
| Dominio | `stg.imprentapyp.com` | `erp.imprentapyp.com` |
| Frontend | imagen `…-stg` (`STG_API_URL`) | imagen `…-prod` (`PROD_API_URL`); sin la variable no se construye |
| Despliegue | automático cada 5 min (timer) | **manual**: `./scripts/deploy-prod.sh sha-<7>` (pide escribir la versión) |
| Datos de demostración | sí (`--demo`) | **nunca** (`--demo` está prohibido con `--env prod`) |
| Archivos subidos | disco local | **R2**, buckets `…-prod` y token propios |
| Secretos cifrados | derivados de `SECRET_KEY` | `TUU_ENCRYPTION_KEY` aparte (se genera sola) |
| Tamaño | 2 núcleos / 12 GB (compartido con dev) | 2 núcleos / 12 GB (lo que queda de la capa gratuita) |

### Paso a paso

1. **Oracle: crear la VM** (Compute → Create instance): Ubuntu 24.04 **aarch64**, forma `VM.Standard.A1.Flex` con **2 OCPU y 12 GB**, disco de
   100 GB, tu llave SSH. Confirma antes en *Limits* que quedan 2 núcleos y 12 GB libres. Si dice «Out of capacity», reintenta más tarde.
2. **Cloudflare R2:** crea los buckets `erpgrafico-media-public-prod` y `erpgrafico-media-private-prod`, activa el acceso público (o un dominio
   propio) solo en el público, y un **token de API limitado a esos dos buckets** (lectura y escritura). Anota *Account ID*, *Access Key ID* y
   *Secret*. No reutilices buckets ni tokens de otros entornos.
3. **GitHub (desde tu PC con `gh`):**
   ```bash
   gh variable set PROD_API_URL --body "https://erp.imprentapyp.com/api"
   gh workflow run images.yml --ref master     # construye también erp-frontend:sha-<7>-prod
   ```
   La imagen de producción solo existe para los builds hechos **después** de definir la variable.
4. **Preparar la VM** (por SSH público la primera vez; luego Tailscale):
   ```bash
   curl -fsSL https://raw.githubusercontent.com/Patricoaa/ERPGrafico/master/scripts/bootstrap-vm.sh -o bootstrap-vm.sh
   bash bootstrap-vm.sh --env prod --domain erp.imprentapyp.com --tailscale-up
   ```
   Crea `.env.prod` con claves nuevas (`SECRET_KEY`, `TUU_ENCRYPTION_KEY`, base de datos) y **se detiene antes del primer despliegue** porque las claves de R2 están vacías.
5. **Completar R2 en `~/erp/.env.prod`:** `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_S3_ENDPOINT_URL` (`https://<ACCOUNT_ID>.r2.cloudflarestorage.com`)
   y `AWS_S3_PUBLIC_CUSTOM_DOMAIN` (dominio del bucket público, ver «Dominio de media pública» abajo; **no** uses `AWS_S3_CUSTOM_DOMAIN`, que es global
   y rompe las URLs firmadas del bucket privado). **Copia todo `.env.prod` a tu gestor de contraseñas:** `SECRET_KEY` y
   `TUU_ENCRYPTION_KEY` no se pueden recuperar y sin ellas un respaldo de la base no devuelve los secretos cifrados.
6. **Acceso: Tailscale y firewall.** Entra por Tailscale (`tailscale up --ssh` ya se ejecutó en el paso 4) y repite `bash bootstrap-vm.sh --env prod --domain erp.imprentapyp.com --ufw`.
   Como ya completaste R2, esta segunda vuelta hace el primer despliegue (con las mismas guardas que `deploy-prod.sh`, sin preguntar).
7. **Cloudflare Access y túnel** (§8, con el hostname de producción, **un túnel propio de esta VM**): primero la aplicación de Access con los correos
   autorizados; después el conector y la ruta `erp.imprentapyp.com` → `http://localhost:8080`.
8. **Despliegues siguientes** (y el primero, si el paso 6 lo omitió): `cd ~/erp && ./scripts/deploy-prod.sh sha-<7 del build con frontend -prod>`.
   Se niega si faltan las claves de R2, `TUU_ENCRYPTION_KEY` o la imagen `-prod`.
9. **Primer usuario** (no hay datos de demostración): `docker compose -f docker-compose.prod.yml -p erpgrafico-prod exec backend python manage.py createsuperuser`.
10. **Verificar:** `~/erp/scripts/staging-status.sh` (en producción dice «despliegue manual» y no exige timer) y abrir `https://erp.imprentapyp.com` en incógnito.

### Actualizar y volver atrás

- Nueva versión: el camino completo, con las tres aprobaciones, está en [release-to-production.md](release-to-production.md).
  Resumen: `./scripts/deploy-prod.sh sha-<nueva>` (imprime qué cambia, avisa de migraciones y el comando para volver).
- Volver atrás: `./scripts/deploy-prod.sh sha-<anterior>`. Ojo: las migraciones ya aplicadas **no** se revierten solas; antes de desplegar algo con migraciones, haz un respaldo.
- `staging-status.sh` avisa cuando hay una versión más nueva que la desplegada.

### Dominio de media pública (imágenes de productos y logo)

El bucket público guarda URLs sin firma; R2 no las sirve por su endpoint de API (responde HTTP 400), así que necesita un dominio propio:

1. Cloudflare → R2 → bucket `erpgrafico-media-public-prod` → **Settings → Custom Domains → Connect domain** → `media.imprentapyp.com` (el dominio ya está en Cloudflare; crea el DNS solo).
2. En `~/erp/.env.prod`: `AWS_S3_PUBLIC_CUSTOM_DOMAIN=media.imprentapyp.com`.
3. Recrea los servicios para que lean el archivo: `cd ~/erp && docker compose -f docker-compose.prod.yml -p erpgrafico-prod up -d --force-recreate backend celery-worker celery-beat && docker compose -f docker-compose.prod.yml -p erpgrafico-prod restart nginx`.
4. El frontend acepta imágenes de cualquier subdominio del dominio de la API (`next.config.ts`), pero esa lista se fija **al construir la imagen**: hace falta una versión construida con este cambio.
5. Comprueba con la prueba de almacenamiento: `PublicMediaStorage … lectura por URL: HTTP 200`.

### 15b. Monitoreo externo de producción

La VM de producción no tiene timer, así que nadie avisa si el sitio cae. Un monitor externo gratuito sobre `https://erp.imprentapyp.com/api/health/`
(responde `{"status":"ok","database":"ok","cache":"ok"}` con HTTP 200, o **503** si falla la base o la caché; no requiere sesión ni expone datos):

1. Crea una cuenta gratuita en [UptimeRobot](https://uptimerobot.com) (o Better Stack; ambos tienen plan gratis con chequeo cada 5 minutos).
2. **Monitor 1 — API:** tipo *HTTP(s) – Keyword*, URL `https://erp.imprentapyp.com/api/health/`, palabra clave `"status":"ok"`, aviso si **no** aparece, intervalo 5 min.
3. **Monitor 2 — sitio:** tipo *HTTP(s)*, URL `https://erp.imprentapyp.com/`, intervalo 5 min (confirma túnel + nginx + frontend).
4. En *Alert Contacts* agrega tu correo (y un segundo medio, como la app móvil de UptimeRobot, para no depender de un solo canal).
5. Prueba que avisa: detén nginx unos minutos (`docker compose -f ~/erp/docker-compose.prod.yml -p erpgrafico-prod stop nginx`), espera el correo y vuelve a levantarlo (`start nginx`).

Qué NO detecta: un fallo de respaldos (eso lo vigila Healthchecks.io) ni una VM encendida pero con el sitio degradado pero «ok» (lentitud).

## 16. Qué falta

Los respaldos cifrados de la base y los secretos ya están diseñados e implementados ([backup-and-restore-postgres.md](backup-and-restore-postgres.md)):
falta **activarlos en producción** (`erp-backup.sh install` + `init`) y hacer la primera prueba de restauración. Siguen pendientes la copia de los archivos de media
a un bucket aparte, la réplica de Postgres en casa (alta disponibilidad, diferida) y el monitoreo externo de producción (hoy esa VM no envía pings de vida
de despliegue porque no tiene timer; los respaldos sí avisan a Healthchecks). El script **no se ha probado en una VM limpia de Oracle**: sí en un contenedor Ubuntu (descarga de
archivos y `.env.prod`), en un despliegue local con las imágenes reales y con tests de su lógica. La primera VM de producción es su prueba
de verdad; si falla un paso, repórtalo y corrige el script y esta guía.

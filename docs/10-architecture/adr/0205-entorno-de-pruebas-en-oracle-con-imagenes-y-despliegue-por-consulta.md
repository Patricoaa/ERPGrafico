---
id: 0205
title: Entorno de pruebas en Oracle Cloud con imágenes en GHCR y despliegue por consulta
status: Accepted
date: 2026-12-10
author: core-team
---

# 0205 — Entorno de pruebas en Oracle Cloud con imágenes en GHCR y despliegue por consulta

Implementado en #621, #622, #623, #624 y #625; incidencias en #620. Guía operativa:
[deploy-oracle-vm.md](../../30-playbooks/deploy-oracle-vm.md). Workflows y scripts: [ci-cd.md](../../40-quality/ci-cd.md).

## Contexto

Hasta ahora el único entorno era el dev server de la LAN (`docker-compose.yml` con Mutagen y recarga en caliente, en modo
desarrollo). No había dónde ver lo ya mergeado **compilado como en producción**, ni forma de ensayar un despliegue, una migración
o una restauración. El presupuesto objetivo es ~$0 (pyme, un solo nodo).

Condiciones del repositorio que condicionan la solución:

- `docker-compose.prod.yml` construía las imágenes en el propio servidor (`build:`). En la VM elegida (1 núcleo, 6 GB) compilar la
  extensión Rust y Next.js tarda de 15 a 40 minutos y puede quedarse sin memoria.
- `NEXT_PUBLIC_API_URL` **se fija al construir** el frontend y `next.config.ts` la parsea con `new URL(...)`: debe ser absoluta.
  Una imagen de frontend sirve para un solo entorno.
- `master` está protegida por un ruleset (PR + checks verdes); los commits de versión del bot llevan `[skip ci]`, lo que también
  omite cualquier workflow disparado por su etiqueta. El repositorio es público.
- El CI (`pipeline.yml`) solo corre en PRs hacia `master`.

Oracle Cloud Always Free ofrece máquinas Ampere A1 (ARM) de hasta 4 núcleos y 24 GB de RAM y 200 GB de disco en total, sin plazo
(cifras de Oracle a la fecha; confirmarlas en la consola antes de crear recursos).

## Decisión

1. **Una VM de Oracle por entorno, con Docker Compose y el mismo `docker-compose.prod.yml`.** Pruebas: 1 núcleo, 6 GB, 50 GB.
   Producción (futura): 3 núcleos, 18 GB, 120 GB. El dev server sigue siendo el entorno de desarrollo diario; no se reemplaza.
2. **Las imágenes se construyen en GitHub Actions, no en la VM.** `images.yml` corre al mergear a `master` (y a mano):
   backend y frontend para `linux/amd64` y `linux/arm64` con runners nativos (gratuitos en repos públicos; sin QEMU), publicados en
   `ghcr.io/patricoaa/erpgrafico/` con la etiqueta `sha-<7 caracteres>`. El frontend lleva sufijo `-stg` y toma
   `NEXT_PUBLIC_API_URL` de la variable del repositorio `STG_API_URL`. Se dispara con el push a `master`, no con la etiqueta de
   versión (por el `[skip ci]` del bot). `docker-compose.prod.yml` conserva `build:` y añade `image:` con `ERP_TAG`: sin esa
   variable construye como antes.
3. **El despliegue es por consulta (pull), no por empuje.** Un timer de systemd (cada 5 minutos) ejecuta
   `scripts/staging-autodeploy.sh`, que pregunta a la API pública de GitHub por el último run exitoso de `images.yml` en `master`;
   si su SHA difiere de `ERP_TAG`, descarga de GitHub el compose, la configuración de nginx y los scripts de ese SHA y ejecuta
   `deploy-staging.sh` (pull, `up -d --no-build`, reinicio de nginx, espera a la API hasta 12 minutos). Un SHA que falla se
   registra y **no se reintenta**; hay interruptor de pausa. En pruebas es automático. **Producción se desplegará de forma
   deliberada, con aprobación manual**, y no usa este timer.
4. **Entrada por Cloudflare Tunnel con Cloudflare Access; sin puertos abiertos.** El contenedor `cloudflared` abre la conexión
   saliente; la ruta publica `http://localhost:8080` (nginx). Access con correo + código protege todo el hostname **antes** de
   publicarlo, porque los datos de demostración usan usuarios con clave conocida. El acceso de administración es por Tailscale
   (SSH) y no se abren puertos en Oracle. El token del túnel nunca pasa por el historial del shell ni por chats.
5. **La configuración vive en un `.env.prod` por entorno, generado en el servidor.** Claves nuevas, nunca copiadas de otro entorno
   (copia en un gestor de contraseñas). La variable es `SECRET_KEY` (la que lee `settings.py`). `POSTGRES_*` y `DATABASE_URL`
   salen del mismo `.env.prod`; el `.env` junto al compose solo guarda `ERP_TAG` y `ERP_ENV` (los escribe `deploy-staging.sh`).
   Un test mantiene `.env.example` alineado con lo que el backend lee.
6. **El aprovisionamiento es reproducible: `scripts/bootstrap-vm.sh` + el playbook.** El script prepara una VM nueva (Docker, swap,
   Tailscale, archivos, `.env.prod`, primer despliegue, túnel, timer); es idempotente, tiene `--dry-run` y no sobrescribe
   configuración existente. Lo único manual son los paneles de terceros (Oracle, Cloudflare Access y ruta, variable de GitHub),
   documentados paso a paso.
7. **Fuera de alcance de este ADR:** producción (imagen de frontend propia con su URL, VM, aprobación), réplica de Postgres en casa,
   respaldos nocturnos a R2 y conmutación manual. Se decidirán y registrarán cuando existan; `bootstrap-vm.sh` solo acepta
   `--env stg` hasta entonces.

## Consecuencias

**Mejora**

- Cada merge a `master` se ve compilado como en producción a los pocos minutos, sin acción humana.
- La VM no compila: solo descarga. Sin riesgo de quedarse sin memoria al construir.
- GitHub no tiene ninguna credencial que entre a la infraestructura, y la VM no expone puertos.
- Montar o rehacer una VM deja de depender de la memoria de quien lo hizo la primera vez.

**Cuesta**

- El frontend es por entorno: producción necesitará su propia construcción y variable.
- Retraso de hasta ~5 minutos tras el build; el estado del despliegue está en `journalctl` de la VM, no en la pestaña Actions.
- Quien mergea a `master` despliega en pruebas. Es aceptable porque `master` exige PR y CI verde, pero `images.yml` no vuelve a
  correr las pruebas: se apoya en esa protección.
- Las imágenes en GHCR son públicas (se comprobó que se descargan sin credenciales): solo contienen código ya público y ningún
  secreto entra en el build. Si algún día se hacen privadas, la VM necesitará `docker login ghcr.io`.
- Si se reconstruye el mismo SHA (por ejemplo, al cambiar `STG_API_URL`), el timer lo ve «al día»: hay que desplegar a mano una vez.
- nginx resuelve la IP del backend solo al arrancar: al recrear el backend hay que reiniciarlo (los scripts ya lo hacen).
- Riesgos propios de Oracle Always Free: falta de capacidad ARM al crear la VM, recuperación de instancias inactivas y suspensión
  de cuentas sin aviso. Mitigaciones: cuenta Pay As You Go con presupuesto de USD 1 y alerta, y copias fuera de Oracle (pendiente,
  punto 7).
- Un solo nodo por entorno: sin alta disponibilidad.
- `bootstrap-vm.sh` se probó en un contenedor Ubuntu y con un despliegue local con las imágenes reales, pero no en una VM limpia de
  Oracle; la primera VM nueva es su prueba definitiva.

## Alternativas consideradas

- **AWS Amplify / capa gratuita de AWS.** Amplify aloja el frontend y su «backend» propio (base de datos, auth, API de datos) y no
  ejecuta Django, Celery ni Redis; obligaría a reescribir el backend. Una EC2 gratuita tiene 1 GB de RAM y la capa clásica dura
  12 meses: no cabe el stack ni es permanente.
- **Construir en la VM** (`up --build`). Funciona, pero tarda 15–40 minutos, puede agotar la memoria y no es reproducible. Se
  conserva solo como alternativa documentada.
- **Imágenes multiarquitectura con QEMU.** Más de 30 minutos por build; los runners arm64 nativos son gratuitos aquí.
- **Despliegue por empuje (GitHub → Tailscale → SSH).** Da estado en Actions y despliegue inmediato, pero exige guardar en GitHub
  una credencial con acceso a la red privada y más configuración de ACL. Se reserva para producción con aprobación manual.
- **Actualizador de imágenes tipo Watchtower.** No coordina cambios de compose, nginx ni migraciones con la versión de la imagen.
- **Abrir 80/443 con certbot.** Exige abrir dos cortafuegos (consola de Oracle e `iptables`) y expone la VM; el túnel evita ambos.
- **Un entorno de vista previa por PR.** No cabe en el límite gratuito de una VM; las PRs se revisan en el dev server.
- **Servicios gestionados con capa gratuita** (Neon, Railway, Vercel; ver `dev-cloud-local-setup.md`). Útiles para desarrollo, pero
  parten el stack en proveedores con límites distintos y no reproducen el despliegue real.

## Enmienda 2026-12-10 — reparto de la capa gratuita y servidor de desarrollo en la misma VM

Medido en la VM de pruebas: ~1,8 GB en uso de 6, ~2 núcleos de carga baja. La VM se redimensionó a **2 núcleos y 12 GB** (cambio de forma en
la consola; se reinicia) para alojar además un **servidor de desarrollo a demanda** (`docker-compose.oracle-dev.yml`, sesión Mutagen
`mutagen-oracle.yml`, `dev.imprentapyp.com` tras Access; ver [remote-dev-server.md §11](../../30-playbooks/remote-dev-server.md)).
(2026-12-12: el dev no tiene Access aplicado; riesgo conocido y aceptado, detallado en esa sección.)
El reparto previsto pasa de pruebas 1/6 + producción 3/18 a **pruebas+dev 2/12 + producción 2/12** (4 núcleos y 24 GB en total), con una VM
de dev separada si compartir resulta caro. El dev corre con límites de memoria por contenedor y se apaga al terminar. Además, tras activar
`ufw` (paso `firewall` de `bootstrap-vm.sh`) el **SSH público queda cerrado**: la administración es solo por Tailscale.

## Enmienda 2026-12-11 — producción

Decidido el punto 7: producción es **otra VM** (2 núcleos / 12 GB, `erp.imprentapyp.com`) con el mismo `bootstrap-vm.sh --env prod`.
- **Frontend propio:** `images.yml` construye además `erp-frontend:sha-<7>-prod` con la variable `PROD_API_URL` (un job `plan` arma la matriz; sin la variable no se construye).
- **Despliegue manual con confirmación:** `scripts/deploy-prod.sh sha-<7>` (sin timer). Se niega si falta la imagen `-prod`, las claves de R2 o `TUU_ENCRYPTION_KEY`, o si la carpeta no es de producción (`ERP_ENV=prod`). Se descartó la aprobación en GitHub porque obliga a guardar allí una credencial con acceso a la red privada.
- **Archivos en R2** con buckets y token propios; **sin datos de demostración** (`--demo` prohibido con `--env prod`).
- **`TUU_ENCRYPTION_KEY`:** `settings.py` ahora la lee (antes `core/crypto.py` la buscaba en `settings` y nunca existía); producción la genera aparte para que rotar `SECRET_KEY` no deje ilegibles los secretos cifrados de la base. Si se pierde, esos secretos no se recuperan ni con respaldo.
- Siguen fuera de alcance: copia de media, réplica en casa y monitoreo externo de producción (los respaldos de base y secretos se decidieron el 2026-12-11, ver más abajo).

### Producción sin Cloudflare Access (2026-12-11)

Producción no usa Access (sin usuarios de demostración), así que el login es la única barrera. Medidas: límite propio de intentos de login (`login`,
10/min por IP; `LOGIN_THROTTLE_RATE`), identidad de cliente fiable (nginx toma la IP de `CF-Connecting-IP` solo si la conexión viene de la propia VM o de la red de
Docker, escribe `X-Forwarded-For` él mismo, y `REST_FRAMEWORK.NUM_PROXIES=1`), access token de 60 min fuera de DEBUG (`JWT_ACCESS_MINUTES`; el frontend renueva con el refresh
token), y cookies de sesión/CSRF `Secure` con `SECURE_PROXY_SSL_HEADER` (`SECURE_COOKIES`). Flujo de aprobación para subir versiones:
[release-to-production.md](../../30-playbooks/release-to-production.md). Pendiente: bloqueo de cuenta tras N fallos (django-axes o similar) y restringir `/admin/`.

### Respaldos (2026-12-11)

- **Herramienta:** restic (cifrado y deduplicado, repositorio en un bucket R2 propio), con Backrest como interfaz web opcional. Se descartaron `pg_dump`+`age`+scripts a medida
  (habría que programar retención, verificación y exploración) y pgBackRest/WAL-G (PITR, pero imagen de Postgres propia y más operación; se evaluará si el volumen lo pide).
- **Qué y cuándo:** `pg_dump` en formato custom, verificado, más `.env`/`.env.prod` (contienen `SECRET_KEY` y `TUU_ENCRYPTION_KEY`, sin los cuales los secretos cifrados de la base son
  irrecuperables). Timer de systemd diario a las 03:30 America/Santiago; retención 7 diarios/4 semanales/12 mensuales; aviso a Healthchecks.io. RPO ≈ 24 h, RTO < 4 h.
- **Pruebas:** restauración mensual en un Postgres temporal (`erp-restore-drill`), **manual y con la contraseña pegada en el momento**, para que la llave que descifra todo no
  viva en ninguna VM de pruebas.
- **Riesgo aceptado:** R2 no ofrece tokens de solo escritura; el token de producción puede borrar el repositorio. Sin copia en casa por decisión del usuario; la mitigación futura es una copia
  independiente desde otra máquina. Alta disponibilidad (réplica) diferida; media no se respalda todavía.
- Runbook: [backup-and-restore-postgres.md](../../30-playbooks/backup-and-restore-postgres.md).

## Referencias

- Playbook: [deploy-oracle-vm.md](../../30-playbooks/deploy-oracle-vm.md)
- CI/CD: [ci-cd.md](../../40-quality/ci-cd.md)
- Recuperación y respaldos: [disaster-recovery-pyme.md](../../30-playbooks/disaster-recovery-pyme.md),
  [backup-and-restore-postgres.md](../../30-playbooks/backup-and-restore-postgres.md)
- Dev server: [remote-dev-server.md](../../30-playbooks/remote-dev-server.md)
- Issue #620 (`.env.example` y entrypoint)

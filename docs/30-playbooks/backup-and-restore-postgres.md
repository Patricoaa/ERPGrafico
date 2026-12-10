---
layer: 30-playbooks
doc: backup-and-restore-postgres
task: "Respaldar la base y la configuración de las VM (pruebas/producción) de forma cifrada, probar las restauraciones y recuperar"
triggers: [backup, respaldo, restore, restaurar, pg_dump, restic, backrest, recuperar base, R2 backup, test de restauración, drill, erp-restore, erp-backup]
preconditions: [deploy-oracle-vm]
validation:
  - "erp-backup-status muestra un último respaldo de menos de 30 h"
  - "erp-restore-drill termina con «PRUEBA OK» (restaurado en una base temporal, con tablas y migraciones)"
  - "el check de Healthchecks.io «backup» está en verde y el de «restore-drill» se pinguea cada mes"
forbidden:
  - confiar en un respaldo que nunca se restauró
  - guardar RESTIC_PASSWORD solo dentro de la VM (sin copia en el gestor de contraseñas, perderla deja todo ilegible)
  - pegar RESTIC_PASSWORD, claves de R2 o el contenido de .env.backup en chats o tickets
  - subir .env.backup al repositorio
  - restaurar sobre producción sin haber leído qué volcado se usa (erp-restore muestra cuál y pide escribir RESTAURAR)
status: active
owner: core-team
last_review: 2026-12-11
kind: runbook
---

# Respaldos y restauración (restic + R2, con interfaz web opcional)

Los datos que no se pueden recuperar si se pierde la VM: **la base de datos** y **los secretos** (`SECRET_KEY` y `TUU_ENCRYPTION_KEY`,
que además cifran las claves de los terminales de pago guardadas en la base). Este diseño los respalda juntos, cifrados, fuera de Oracle.
Decisiones y razones: [ADR-0205](../10-architecture/adr/0205-entorno-de-pruebas-en-oracle-con-imagenes-y-despliegue-por-consulta.md) (enmienda de respaldos).

## El diseño en una pantalla

| Pregunta | Respuesta |
|---|---|
| **Qué** se respalda | `pg_dump` (formato custom, verificado con `pg_restore --list`) + `~/erp/.env` + `~/erp/.env.prod` |
| **Dónde se ejecuta** | En la propia VM, con un timer de systemd (`erp-backup.timer`). Producción como obligatorio; pruebas, opcional |
| **Cuándo** | Todos los días a las **03:30 hora de Santiago** (`Persistent=true`: si la VM estaba apagada, respalda al encender) |
| **Dónde se guarda** | (1) Últimos 3 volcados en `~/erp/backups` de la VM; (2) **repositorio restic cifrado en un bucket R2 propio** (`erpgrafico-backups-prod`), distinto de los de media |
| **Cifrado** | restic cifra y deduplica todo con la contraseña del repositorio (`RESTIC_PASSWORD`). Sin ella no se lee nada |
| **Retención** | 7 diarios, 4 semanales, 12 mensuales (la aplica el propio respaldo con `forget --prune`) |
| **Aviso si falla** | Healthchecks.io: `/start`, éxito o `/fail`; un check diario y otro mensual para la prueba de restauración |
| **Cómo se prueba** | `erp-restore-drill`: baja el último respaldo, lo restaura en un Postgres temporal, comprueba tablas y migraciones. Mensual, a mano |
| **Cómo se restaura** | `erp-restore`: muestra qué volcado, pide escribir `RESTAURAR`, hace un volcado de seguridad, detiene la app, restaura, migra y levanta |
| **Interfaz web** | Backrest (sobre restic) en `127.0.0.1:9898`, por túnel SSH; sirve para navegar y restaurar archivos |

**RPO** (lo máximo que se pierde): ~24 h. **RTO** (tiempo para volver): menos de 4 h con una VM nueva (ver §7).

## Qué NO cubre (decisiones conscientes)

- **Archivos de media** (buckets R2 `…-media-…-prod`): R2 los replica por sí mismo, pero **un borrado accidental no se deshace**. Una copia
  periódica a otro bucket queda como mejora pendiente.
- **Recuperación a un instante exacto** (PITR): requiere archivar el registro de transacciones (pgBackRest/WAL-G) y una imagen de Postgres propia.
  Se hará cuando el volumen lo justifique.
- **Alta disponibilidad** (una réplica que toma el relevo): diferida. Un respaldo devuelve datos en horas; la réplica es otra pieza.
- **Borrado malicioso:** el token de R2 de producción puede borrar (R2 no ofrece tokens de solo escritura). Quien entre a la VM podría
  borrar el repositorio. Mitigación futura: copia independiente desde otra máquina a un segundo bucket.
- **Redis** (caché y cola): se reconstruye; las tareas en vuelo al caer se pierden.

## 1. R2: bucket y token de respaldos (una vez)

1. Cloudflare → **R2 → Create bucket** → `erpgrafico-backups-prod` (región automática).
2. **R2 → Manage API tokens → Create API token**: permiso **Object Read & Write**, limitado a **solo ese bucket**. Anota *Access Key ID*, *Secret Access Key*
   y el endpoint `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`.
3. Para la VM de pruebas (que solo probará restauraciones) crea **otro token** con **Object Read only** sobre el mismo bucket.
4. Elige la **contraseña del repositorio**: una frase larga y única. Guárdala **ahora** en tu gestor de contraseñas y en papel.

## 2. Instalar en la VM de producción

```bash
ssh oracle-prod
# Si la VM ya existía, trae los archivos nuevos primero:
cd ~/erp/scripts && curl -fsSLO https://raw.githubusercontent.com/Patricoaa/ERPGrafico/master/scripts/erp-backup.sh && chmod +x erp-backup.sh
mkdir -p ~/erp/deploy/backup ~/erp/deploy/systemd ~/erp/deploy/backrest
for f in deploy/backup/env.backup.example deploy/systemd/erp-backup.service deploy/systemd/erp-backup.timer deploy/backrest/docker-compose.yml; do
  curl -fsSL https://raw.githubusercontent.com/Patricoaa/ERPGrafico/master/$f -o ~/erp/$f; done

~/erp/scripts/erp-backup.sh install        # instala restic, crea ~/erp/.env.backup (600) y el timer (sin activarlo)
nano ~/erp/.env.backup                     # RESTIC_REPOSITORY, AWS_*, RESTIC_PASSWORD, ping de Healthchecks
~/erp/scripts/erp-backup.sh init           # crea el repositorio, activa el timer y hace el PRIMER respaldo
```

`RESTIC_REPOSITORY` tiene la forma `s3:https://<ACCOUNT_ID>.r2.cloudflarestorage.com/erpgrafico-backups-prod`.
En una VM creada con `bootstrap-vm.sh` actual, los archivos ya están: solo `install`, editar e `init`.

**Healthchecks.io** (gratis): crea el check **backup** con horario diario `30 3 * * *`, zona `America/Santiago`, margen 2 h, y copia su URL de ping a
`HEALTHCHECKS_BACKUP_PING_URL`. Crea otro, **restore-drill**, mensual (periodo 31 días, margen 7 días), para `HEALTHCHECKS_DRILL_PING_URL`.

Comprueba: `erp-backup-status` → «último respaldo hace 0.x h», y `~/erp/scripts/staging-status.sh` ahora tiene una sección **Respaldos**.

## 3. Operación diaria (atajos de la shell)

| Quiero… | Comando |
|---|---|
| Ver si el respaldo está al día | `erp-backup-status` (también en `erp-status`) |
| Respaldar ahora (antes de un despliegue con migraciones) | `erp-backup` |
| Ver qué hay guardado | `erp-backups` |
| Probar que se puede restaurar | `erp-restore-drill` |
| Restaurar la base de esta VM | `erp-restore [id]` (ver §5) |
| Abrir la interfaz web | `erp-backup-ui` (te dice el túnel) |

El script sale con error y avisa a Healthchecks si el volcado es sospechosamente pequeño, no se puede leer, o restic falla; **no sube un volcado dudoso**.

## 4. Prueba mensual de restauración (el primer lunes del mes)

Un respaldo que nunca se restauró no es un respaldo. La prueba corre en una base temporal y **no toca nada real**, así que puede hacerse en
producción o, mejor, **en la VM de pruebas** (otra máquina: prueba también que el respaldo no depende de la VM original).

En la VM de pruebas, una vez:
```bash
~/erp/scripts/erp-backup.sh install --drill-only      # restic + plantilla .env.backup
nano ~/erp/.env.backup    # RESTIC_REPOSITORY, claves de SOLO LECTURA, RESTIC_PASSWORD VACÍA (te la pide)
                          # y descomenta BACKUP_TAG=erp-prod (esta VM busca por defecto los respaldos «erp-stg»)
```
Cada mes:
```bash
erp-restore-drill       # pega la contraseña del repositorio desde tu gestor cuando la pida
```
Termina en **«PRUEBA OK»** si el volcado se restauró sin errores y la base tiene tablas y migraciones; muestra filas de tablas clave y avisa a Healthchecks.
Si dice **«PRUEBA FALLIDA»**: el respaldo no es confiable; ejecuta `erp-backup` en producción y repite; si persiste, abre un incidente.
Con `--keep` el contenedor temporal queda para inspeccionarlo con `psql`.

**Una vez al trimestre**, además: `erp-restore-drill` desde un equipo que no sea ninguna VM (tu PC con restic y docker), para confirmar que
solo con la contraseña y el token se recupera.

## 5. Restaurar de verdad (la base de la VM actual)

Cuando hay corrupción, un borrado o un despliegue que dañó datos (y los datos de después del respaldo se aceptan perder).

```bash
erp-backups                 # elige la instantánea (por defecto, la más reciente)
erp-restore                 # o: erp-restore <id>   |   erp-restore --file ~/erp/backups/erpgrafico-….dump
```
Qué hace, en este orden: valida que el volcado se lee → te muestra **cuál** y pide escribir `RESTAURAR` → **volcado de seguridad** de la base actual
(`~/erp/backups/pre-restore-….dump`) → detiene backend, workers y frontend → borra y recrea la base → `pg_restore` → levanta la app, aplica migraciones pendientes,
reinicia nginx → comprueba que la API responde. Cualquier otra respuesta cancela sin cambiar nada. Para deshacer una restauración equivocada:
`erp-restore --file ~/erp/backups/pre-restore-….dump`.

## 6. Interfaz web (Backrest)

Opcional; sirve para navegar instantáneas y restaurar archivos sueltos con clics. No reemplaza a `erp-restore` para la base.
```bash
cd ~/erp/deploy/backrest && docker compose up -d       # en la VM
ssh -L 9898:127.0.0.1:9898 oracle-prod                  # en TU PC; luego abre http://localhost:9898
```
La primera vez crea usuario y contraseña, y añade el repositorio con los mismos datos de `.env.backup`. **Nunca** lo publiques por el túnel de Cloudflare.

## 7. Recuperación total: la VM de producción se perdió

Tiempo esperado: 1–3 h. Necesitas: **la contraseña del repositorio**, un token de R2 con lectura del bucket de respaldos, y acceso a Oracle y a Cloudflare.

1. Crea la VM nueva (guía [deploy-oracle-vm.md](deploy-oracle-vm.md) §15, pasos 1–3) y entra por SSH.
2. Prepara la VM **sin generar secretos nuevos**:
   `bash bootstrap-vm.sh --env prod --domain erp.imprentapyp.com --skip env,deploy,demo,tunnel,timer --ufw`
3. Trae restic y la configuración: `~/erp/scripts/erp-backup.sh install --drill-only`, completa `~/erp/.env.backup` (repositorio, token de lectura, contraseña
   y `BACKUP_TAG=erp-prod`, porque esta VM aún no tiene `ERP_ENV=prod` en su `.env`).
4. **Recupera los secretos:** `~/erp/scripts/erp-backup.sh restore-secrets` (deja `.env` y `.env.prod` con permisos 600; no sobrescribe).
5. Despliega con ellos: `bash bootstrap-vm.sh --env prod --domain erp.imprentapyp.com --tag sha-<la última> --skip base,docker,swap,tailscale,firewall,files,demo,tunnel,timer`
   (no regenera `.env.prod` porque existe).
6. **Restaura la base:** `~/erp/scripts/erp-backup.sh restore`.
7. Túnel nuevo en Cloudflare (token nuevo) y ruta `erp.imprentapyp.com` → `http://localhost:8080`; verifica con `staging-status.sh` y entrando con un usuario real.
8. Vuelve a dejar los respaldos operativos: token de lectura y escritura en `.env.backup` y `erp-backup.sh init`.
9. Documenta el incidente (qué se perdió: desde el último respaldo) y revisa [disaster-recovery-pyme.md](disaster-recovery-pyme.md).

## 8. Si algo falla

| Síntoma | Causa probable | Qué hacer |
|---|---|---|
| `erp-backup-status` dice «supera el límite» | El timer no corrió o falló | `systemctl status erp-backup.service`, `journalctl -u erp-backup.service -n 50`; luego `erp-backup` a mano |
| `Fatal: wrong password or no key found` | `RESTIC_PASSWORD` equivocada | Usa la del gestor de contraseñas; si se perdió, el repositorio **no se recupera**: crea uno nuevo y respalda de cero |
| `repository does not exist` | URL mal escrita o falta `init` | Revisa `RESTIC_REPOSITORY`; `erp-backup.sh init` |
| `Access Denied` / `403` | Token sin permiso sobre ese bucket | Token «Object Read & Write» limitado a `erpgrafico-backups-prod` |
| Volcado «sospechosamente pequeño» | `db` caído o credenciales distintas | `erp-ps`; revisa `POSTGRES_USER`/`POSTGRES_DB` del contenedor |
| `pg_restore reportó errores` en la prueba | Extensión no disponible o volcado dañado | Repite la prueba; si persiste, `erp-backup` y vuelve a probar |
| La restauración quedó a medias | Corte durante `erp-restore` | Vuelve a ejecutar `erp-restore`; el volcado de seguridad está en `~/erp/backups/pre-restore-*.dump` |

## Definición de hecho

- [ ] Bucket y tokens de R2 creados; contraseña del repositorio en el gestor de contraseñas **y en papel**.
- [ ] `erp-backup.sh init` hecho; `erp-backup-status` en verde y el check de Healthchecks recibiendo pings.
- [ ] Primera `erp-restore-drill` ejecutada y en «PRUEBA OK» (en la VM de pruebas).
- [ ] Recordatorio mensual de la prueba (el check `restore-drill` avisa si pasan 38 días sin ella).
- [ ] Leído el §7 (recuperación total) por quien opere producción.

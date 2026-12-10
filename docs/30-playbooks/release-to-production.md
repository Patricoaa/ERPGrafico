---
layer: 30-playbooks
doc: release-to-production
task: "Subir una versión nueva al entorno productivo pasando por las aprobaciones (código, pruebas, decisión) y volver atrás si falla"
triggers: ["subir a producción", "desplegar en producción", "nueva versión", "release", "deploy-prod", "aprobación", "volver atrás", "rollback", "pase a producción", "erp.imprentapyp.com"]
preconditions: [deploy-oracle-vm, ci-cd, backup-and-restore-postgres]
validation:
  - "scripts/staging-status.sh en producción termina con «todo en orden» y la versión desplegada es la aprobada"
  - "el login de https://erp.imprentapyp.com funciona y el flujo que cambió se probó a mano"
forbidden:
  - desplegar en producción una versión que no pasó antes por el entorno de pruebas
  - usar --yes salvo para volver atrás con urgencia
  - desplegar una versión con migraciones sin un respaldo de la base del mismo día
  - mergear a master un cambio que no quieres ver en pruebas en los próximos minutos (pruebas se actualiza sola)
status: active
owner: core-team
last_review: 2026-12-11
kind: runbook
---

# Subir una versión a producción (con aprobación)

Una versión llega a producción cuando **tres personas o momentos distintos** la aprueban. Nada llega solo: el autodespliegue
existe en pruebas, no en producción.

```
cambio ──► PR ──► CI verde + revisión ──► merge a master ──► build de imágenes ──► pruebas (automático)
          (1) aprobación de código                                                     │
                                                                                       ▼
 producción ◄── deploy-prod.sh ◄── respaldo ◄── (3) decisión de desplegar ◄── (2) verificación en pruebas
```

| Puerta | Quién aprueba | Qué mira | Cómo queda constancia |
|---|---|---|---|
| **1. Código** | Revisor de la PR | Diff, CI en verde (tests, tipos, seguridad), migraciones | La PR mergeada en GitHub |
| **2. Funcional** | Quien conoce el negocio | El cambio funciona en **pruebas**, con datos de demostración, y nada más se rompió | El sha probado (se anota en el paso 5) |
| **3. Decisión** | Quien opera producción | Qué cambia, si hay migraciones, que haya respaldo, que sea buen momento | Escribir la versión en `deploy-prod.sh` |

## Paso a paso

### 1. Mergear a `master` (puerta 1)
Con el CI verde y la PR revisada. Al mergear, `Build Images` publica las imágenes `sha-<7>` (backend, frontend de pruebas y frontend de
producción) y **pruebas las despliega sola** en unos 5–10 minutos. Un commit de versión del bot (`chore(release)`) llega después con
`[skip ci]`: **no es una versión nueva** que desplegar; usa siempre el sha del build.

### 2. Anotar qué versión se quiere subir
Mira qué hay desplegado en pruebas y que su build haya terminado:
```bash
gh run list --workflow images.yml --limit 3          # el primero en verde es la candidata
ssh oracle-stg '~/erp/scripts/staging-status.sh'     # «al día» con ese sha
```
La versión candidata es **ese `sha-…` de pruebas**. No elijas otra: lo que se aprueba es lo que se probó.

### 3. Verificar en pruebas (puerta 2)
En `https://stg.imprentapyp.com`:
- [ ] El cambio funciona (el flujo exacto de la PR, no solo «carga la página»).
- [ ] Lo de siempre sigue funcionando: iniciar sesión, abrir una venta, un documento, un reporte.
- [ ] Sin errores nuevos: `ssh oracle-stg 'docker compose -f ~/erp/docker-compose.prod.yml -p erpgrafico-prod logs --tail=100 backend'`.
- [ ] Si la versión **incluye migraciones**: probaron con datos de demostración y tardan poco.
- [ ] `ssh oracle-stg '~/erp/scripts/staging-status.sh'` en «todo en orden».

Si algo falla: **no se sube**. Se corrige con otra PR y se repite desde el paso 1.

### 4. Respaldo de la base (obligatorio si hay migraciones; recomendado siempre)
En la VM de producción (`ssh oracle-prod`):
```bash
mkdir -p ~/backups && cd ~/erp
docker compose -f docker-compose.prod.yml -p erpgrafico-prod exec -T db pg_dump -U postgres -Fc erpgrafico > ~/backups/pre-$(date +%F-%H%M).dump
ls -lh ~/backups | tail -3        # debe pesar algo; un archivo de 0 bytes no sirve
```
Este respaldo vive en la misma VM: protege de un despliegue malo, **no** de perder la VM. Los respaldos nocturnos fuera de Oracle
están pendientes (ver [backup-and-restore-postgres.md](backup-and-restore-postgres.md) y
[disaster-recovery-pyme.md](disaster-recovery-pyme.md)).

### 5. Desplegar (puerta 3)
Elige un momento sin uso (la imprenta cerrada, no en pleno cierre de caja). En la VM de producción:
```bash
cd ~/erp
./scripts/deploy-prod.sh sha-<7 de pruebas>
```
El script **no despliega todavía**: antes de pedir confirmación muestra
- la versión actual y la nueva, y el comando exacto para volver;
- **qué cambia**: los commits entre ambas versiones y, en un aviso destacado, si incluye **migraciones** de base de datos;
- si la versión nueva es en realidad **anterior** (es volver atrás);
y se niega si falta la imagen `-prod`, las claves de R2, `TUU_ENCRYPTION_KEY` o si la carpeta no es de producción.
Revisa esa lista contra lo que aprobaste en la puerta 1. Para confirmar, **escribe la versión** completa. Cualquier otra cosa cancela
sin cambiar nada. Anota en la PR o en tu bitácora: «sha-… desplegado en producción el <fecha>».

Tarda entre 1 y 12 minutos (si hay migraciones, más). El script espera a que la API responda.

### 6. Verificar en producción
```bash
~/erp/scripts/staging-status.sh        # «despliegue manual», todo ✓ y la versión nueva
```
En `https://erp.imprentapyp.com` (ventana de incógnito): iniciar sesión y repetir el flujo que cambió. Si algo está mal, vuelve atrás ya.

### 7. Volver atrás (si algo falla)
```bash
./scripts/deploy-prod.sh sha-<versión anterior>          # la que imprimió el paso 5 («Para volver atrás»)
```
Con prisa real puedes añadir `--yes`. **Las migraciones ya aplicadas no se revierten solas**: si la versión nueva migró la base y el
código anterior no la entiende, restaura el respaldo del paso 4 (ver [backup-and-restore-postgres.md](backup-and-restore-postgres.md)):
se pierden los datos escritos después del respaldo, así que decídelo con calma. Por eso las migraciones deben ser compatibles hacia atrás.

## Reglas prácticas

- **Un cambio por vez** en producción, salvo que estén juntos en un mismo build: más fácil de entender y de revertir.
- **Hotfix:** mismo camino, más corto: PR mínima → merge → pruebas (verificar solo lo roto) → respaldo → producción. No se salta pruebas.
- **No mergees nada que no quieras ver en pruebas**: se despliega solo. Si quieres congelar pruebas, `touch ~/.erp-deploy/pause` en esa VM.
- Si `Build Images` falla (a veces el registro tarda en ver lo publicado), reintenta con `gh run rerun <id> --failed` antes de investigar.
- Las versiones que se desplegaron quedan en el historial de GitHub (PRs) y en `~/erp/.env` (`ERP_TAG`); anótalas con fecha.

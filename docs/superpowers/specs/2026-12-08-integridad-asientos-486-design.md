# Cierre de #486, comandos destructivos y endurecimiento de la integridad de asientos

Fecha: 2026-12-08 · Destino en el repo: `docs/superpowers/specs/2026-12-08-integridad-asientos-486-design.md`

## Intención

#486 pide vaciar `core/tests/data/ledger_violations.txt`. #596 dejó 9 tests de 58. Además de vaciarla,
queremos que la regla G60 la cumpla también el producto, no solo el control de fin de test. Al revisarlo
apareció un riesgo aparte: los comandos de carga y purga de datos no tienen ningún freno.

## Objetivos

1. Ningún test queda exceptuado por lista; la única excepción es `@pytest.mark.invalid_ledger("motivo")`.
2. La carga de demostración no se puede ejecutar fuera de desarrollo, y purgar exige confirmación.
3. No se puede publicar un asiento de menos de dos líneas.
4. `setup_demo_data` publica solo por `JournalEntryService.post_entry`.
5. No se agregan, cambian ni borran líneas de un asiento `POSTED`, `CLOSED` o `REVERSAL`.

## Fuera de alcance

- Totales de documentos, stock y tesorería (#488).
- Bloquear `bulk_create`, `QuerySet.update()`, `TRUNCATE` y SQL directo (sin trigger en la base).
- Cambiar la regla G60 o la excepción de `tax/signals.py` al reabrir un período.
- Respaldar antes de purgar: los datos del servidor de desarrollo son desechables (confirmado por el
  usuario el 2026-12-08). Revisar cuando exista producción o datos que conservar.
- Reescribir los datos de prueba que #596 ya corrigió, salvo donde el bloqueo nuevo lo exija.

Sería un fracaso: que la carga de demostración o el workflow E2E dejen de funcionar, o aflojar un test
(subir límites de consultas sin justificarlo, marcarlo `invalid_ledger`) para que pase.

## Enfoques para el bloqueo de líneas

| Enfoque | Cubre | No cubre | Costo |
|---|---|---|---|
| **Señales `pre_save` / `pre_delete` (elegido)** | `create`, `save`, `delete`, borrado masivo y en cascada | `bulk_create`, `update()` | Bajo |
| `save()` / `delete()` del modelo | `create`, `save`, `delete` de una línea | además, el borrado masivo | Bajo |
| Trigger en Postgres | Todo | — | Alto; SQLite local no lo ejercita |

Elegido por el usuario: señales. Cubren los caminos que el código usa hoy y se comportan igual en
SQLite y Postgres.

## Entrega: cuatro PR en orden, cada uno desde master (sin apilar)

El 4 requiere el 2 y el 3 mergeados.

### PR 1 — Vaciar y retirar la lista (cierra #486)

- Ayuda común en `accounting/tests/` que publica un asiento válido: borrador, líneas y `post_entry`.
- Corregir los 9 tests:
  - `treasury/tests/test_movement_edit_policy.py` (3): `_with_entry`; la variante `DRAFT` sigue en borrador.
  - `treasury/tests/test_owned_payment_annulment.py` (3): fixture `f29_payment`.
  - `treasury/tests/test_p19_selectors.py` (1): contrapartida en una tercera cuenta.
  - `tax/tests/test_p27a_period_status_guard.py` (1).
  - `hr/tests/test_hr_relations.py` (1): `_add_posted_payroll`.
- Borrar `ledger_violations.txt`, su lectura en `core/tests/ledger_guard.py` (`BASELINE`,
  `LEDGER_GUARD_BASELINE`) y las tres pruebas de `test_ledger_guard.py` que dependen de la lista.
- Actualizar `docs/40-quality/testing.md`; anotar en ADR-0177 que la lista heredada se retiró.

### PR 2 — Frenos a los comandos destructivos

Hoy `setup_demo_data --purge` hace `TRUNCATE ... CASCADE` de todas las tablas salvo tipos de contenido y
permisos, sin confirmación ni freno por entorno; la imagen `production` incluye el comando, y la carga
crea usuarios con claves débiles.

- `setup_demo_data` completo (con o sin `--purge`) falla con `CommandError` si `DEBUG` está apagado.
  Sin variable para saltarlo.
- `--purge` pide escribir el nombre de la base antes de truncar. Se agrega `--no-input`, válido solo si
  además está definida `ALLOW_PURGE_WITHOUT_CONFIRM=1`.
- Tests de las tres negativas (sin `DEBUG`, nombre equivocado, `--no-input` sin variable). El test que
  ya llama al comando (`inventory/tests/test_pricing_consumers.py`) pasa a activar `DEBUG`.
- Eliminar `core/management/commands/purge_data.py`, después de buscar en todo el repo quién lo usa. Si
  algo lo usa, detenerse y preguntar.
- Actualizar la documentación que muestre `setup_demo_data --purge` (incluida la primera línea del
  archivo y el playbook del servidor de desarrollo, si lo menciona).
- Comprobar antes de mergear que el servidor de desarrollo corre con `DEBUG` activo (sin leer secretos:
  `python manage.py shell -c "from django.conf import settings; print(settings.DEBUG)"`). El workflow
  E2E ya define `DEBUG=1`.

### PR 3 — Publicación estricta

- `JournalEntryService.post_entry` exige al menos dos líneas; mensaje acorde. Con test.
- `setup_demo_data`: `_create_opening_balance` y `_add_initial_stock` crean en borrador y publican por
  `post_entry` al final. Si no hay líneas, no queda asiento. Si quedan descuadradas (stock sin
  socios), el comando falla con el error de `post_entry`.
- `posting_paths.txt`: quedan fuera las dos entradas de demostración.

Medido con la suite completa (3414 pasan): hoy ningún test publica por `post_entry` con menos de dos líneas.

### PR 4 — Líneas inmutables

- Receptores `pre_save` y `pre_delete` de `JournalItem` en `accounting/`: rechazan con
  `ValidationError` si el asiento de la línea afecta saldos. Al modificar, se revisan el asiento
  anterior y el nuevo. El estado se lee de la base, no de la instancia en memoria. `raw=True` se ignora.
- Mensaje: el asiento está publicado; se anula o se reversa.
- Sin excepciones ni interruptor para desactivarlo: `purge_data` ya no existe (PR 2) y `TRUNCATE` no
  dispara señales.
- `JournalEntryService.discard` sigue funcionando con borradores (sus dos usos actuales) y pasa a
  rechazar un asiento publicado.
- Adaptar los tests que agregan líneas a asientos publicados (unos 13 archivos; el grueso es
  `core/tests/fixtures/financial_baseline.py`). Los saldos de referencia no deben cambiar.
- Los dos tests de ADR-0115 que agregan y borran líneas en un publicado pasan a comprobar el rechazo.
- Regla nueva `verificada` en `GOVERNANCE.md` y ADR-0200 (verificar el número libre al escribirlo).
  Actualizar el supuesto de `accounting/balances.py`.

## Verificación

Por PR: suite del backend, `ruff`, y CI sobre Postgres. En el PR 2, además, ejecutar el workflow E2E a
mano. En el 3 y el 4, `audit_document_integrity --strict` en el servidor de desarrollo, previa
comprobación de Mutagen. Como sus datos son desechables, la carga se puede probar allí con `--purge`
una vez mergeados el PR 2 y el 3, avisando antes de ejecutarla.

## Riesgos

- Una ruta no ejercitada por los tests que edite líneas publicadas fallaría en uso real. Antes del PR 4,
  revisar a mano cada `JournalItem.objects.create` y `.save()` del producto.
- La señal agrega una consulta por línea guardada; puede mover límites de tests de consultas.
- La sonda no ve `bulk_create` ni `update()`.
- No se buscó todavía en todo el repo quién invoca `purge_data` o `setup_demo_data`.

## Decisiones tomadas por quien redacta (revisar)

- El PR 1 cierra #486; los PR 2, 3 y 4 van en issues nuevos: uno para los comandos y otro para la
  integridad de asientos.
- La lista se elimina en vez de quedar vacía.
- Fuera de desarrollo el comando se bloquea sin posibilidad de saltarlo.
- El nombre de la variable `ALLOW_PURGE_WITHOUT_CONFIRM`.

## A criterio de quien implemente

Nombres de la ayuda de tests, ubicación exacta de los receptores y cómo evitar consultas de más.

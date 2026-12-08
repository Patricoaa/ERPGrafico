---
id: 0188
title: Los documentos se numeran con un contador bloqueado por modelo
status: Accepted
date: 2026-12-08
author: core-team
---

# 0188 — Los documentos se numeran con un contador bloqueado por modelo

Issue #573. Relacionado: ADR-0187 (asientos).

## Contexto

`SequenceService.get_next_number` calculaba «último + 1» leyendo la fila más reciente, sin bloqueo.
Se reprodujo sobre PostgreSQL con órdenes de venta, órdenes de trabajo y contactos: dos creaciones
simultáneas reciben el mismo número y una falla con `IntegrityError`.

## Decisión

1. Un contador por modelo (`core.DocumentSequence`), bloqueado con `select_for_update` hasta que
   confirma la transacción. Las órdenes de trabajo con prefijo de año tienen un contador por año.
2. `save()` numera e inserta en la misma transacción (`SequenceService.numbering`). Si el guardado
   falla, el número vuelve y la instancia queda sin él.
3. El contador nace del mayor número existente; no hay migración de datos.
4. Un número ya usado (escrito por código o importado) se salta.

## Consecuencias

- Una operación revertida no deja huecos. **Borrar** un documento sí puede dejarlos, como antes; si
  era el último, su número ya no se reutiliza. No se pidió numeración estricta como en los asientos.
- Las creaciones de un mismo tipo se turnan hasta que confirma la transacción anterior.
- **Riesgo de interbloqueo:** dos transacciones que tomen dos contadores (incluido el de asientos) en
  orden contrario se bloquean entre sí y PostgreSQL aborta una. El cobro del POS y el despacho toman
  primero los de documentos y después el de asientos; el resto de los flujos no se ha revisado.
- `get_next_number` ya no acepta `filter_kwargs`, que no tenía llamadores.

## Alternativas

- **Secuencias de PostgreSQL:** sin esperas, pero cada operación fallida consume un número y los tests
  sobre SQLite necesitarían otro camino.
- **Reintentar ante `IntegrityError`:** obliga a repetir la transacción completa en cada llamador.

---
id: 0200
title: Los apuntes de un asiento publicado son inmutables
status: Accepted
date: 2026-12-09
author: core-team
---

# 0200 — Apuntes publicados inmutables

## Contexto

La edición de un asiento publicado estaba bloqueada solo en la API (ADR-0091). Desde el ORM se podían
agregar o borrar apuntes y dejarlo descuadrado, contra G60. ADR-0115 daba ese bloqueo por supuesto.

## Decisión

- Regla **G62**: no se crean, cambian ni borran apuntes de un asiento `POSTED`, `CLOSED` o `REVERSAL`.
  Se corrige anulando (`void`) o reversando (`reverse_entry`).
- La hacen cumplir señales `pre_save` y `pre_delete` de `JournalItem` (`accounting/immutability.py`),
  que leen el estado de la base. No hay interruptor para desactivarlas.
- Se retiran los receptores de ADR-0115 que recalculaban saldos al guardar o borrar un apunte: ya no
  pueden ocurrir sobre un asiento que afecte saldo. El recálculo al cambiar el estado se mantiene.

Se descartó un trigger en Postgres: cubriría también SQL directo, pero las pruebas locales (SQLite) no lo
ejercitarían. Bloquear en `save()`/`delete()` del modelo no cubría el borrado masivo.

## Consecuencias

- `bulk_create`, `QuerySet.update()`, `TRUNCATE` y SQL directo no disparan señales y quedan fuera del
  bloqueo. El producto escribe los apuntes en borrador y publica después.
- Datos de prueba y de carga deben crear el asiento en borrador, agregar los apuntes y publicar.
- Una consulta por apunte guardado o borrado.
- `loaddata` (`raw=True`) no se bloquea ni recalcula saldos; para eso está `refresh_account_totals`.

---
id: 0187
title: Los asientos se numeran con un contador bloqueado y se anulan en vez de borrarse
status: Accepted
date: 2026-12-07
author: core-team
---

# 0187 — Numeración de asientos sin huecos

## Contexto

El número se calculaba como «último asiento + 1» sin bloqueo, así que dos creaciones simultáneas chocaban y
una operación entera se revertía (#566). Además varios procesos borraban asientos, lo que deja huecos en la
numeración.

## Decisión

- `JournalEntrySequence`, una sola fila, guarda el último número. Quien numera la bloquea hasta confirmar su
  transacción. Una secuencia de PostgreSQL se descartó porque no devuelve números tras un rollback.
- Un asiento no se elimina. `JournalEntryService.void` lo deja en `CANCELLED` conservando número y líneas;
  respeta las referencias igual que antes el borrado (protegidas: error; opcionales: quedan vacías).
- `JournalEntryService.discard` borra y devuelve el número, solo para un asiento descartado en la misma
  transacción que lo creó.
- `JournalEntry.delete()` lanza error.

## Consecuencias

- Las transacciones que crean asientos se turnan desde que numeran hasta que confirman. Si dos toman además
  otros bloqueos en orden inverso, PostgreSQL aborta una.
- Los asientos anulados aparecen en el libro diario; no afectan saldos ni salen en el impreso del período.
  Sus líneas siguen contando como uso de la cuenta.
- Los huecos anteriores a este cambio no se rellenan.
- `QuerySet.delete()` no pasa por la protección; queda para la purga de datos, que también borra el contador.
- Solo cubre asientos. `SequenceService`, que numera otros documentos, no cambia.

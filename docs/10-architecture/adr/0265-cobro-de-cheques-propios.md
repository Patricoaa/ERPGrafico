---
id: 0265
title: Cobrar un cheque propio registra la salida del banco
status: Proposed
date: 2026-12-29
author: core-team
---

# 0265 — Cobro de cheques propios

Enmienda [ADR-0035](0035-checks-issued-endorsed.md) en el sentido de la transferencia de `mark_cashed()`. Issue #978.

## Contexto

ADR-0035 define que al cobrarse un cheque propio se debita el pasivo «Cheques Girados» y se acredita el banco. Había dos errores:

- «Marcar cobrado por banco» llama a `checks/{id}/clear/`, que solo cambiaba el estado. Nada llamaba a `mark_cashed()`.
- `mark_cashed()` creaba la transferencia `pasivo → banco`. En una transferencia el origen se acredita y el destino se debita, así que el asiento era el contrario al decidido: aumentaba el pasivo y el banco.

## Decisión

1. **`CheckService.clear()` distingue la dirección.** Uno recibido solo cambia de estado, porque el dinero entró con el depósito. Uno propio pasa por `mark_cashed()`. El endpoint y su permiso (`treasury.change_check`) no cambian.
2. **`mark_cashed()` crea una TRANSFER `banco → pasivo`:** acredita el banco y debita «Cheques Girados». El movimiento queda en `settlement_movement`.
3. **Sin cuenta de banco o de cheques girados, el cobro se rechaza.** Antes cambiaba el estado sin mover dinero.

## Consecuencias

- El saldo del banco baja al cobrarse el cheque, y ese egreso se puede conciliar con la cartola.
- Rige la validación de la línea de crédito de la cuenta: un cobro que exceda saldo y cupo se rechaza.
- La fecha del movimiento es la del día en que se marca. La interfaz no permite elegir otra.
- Los cheques propios cobrados antes de este cambio no se corrigen solos: tienen estado `CLEARED` y `settlement_movement` vacío.

## Alternativas consideradas

- **Endpoint propio `mark_cashed/`:** amplía la API pública y deja `clear/` como vía para cobrar sin movimiento.

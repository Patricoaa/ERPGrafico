---
id: 0213
title: Alta de banco con sus cuentas y tarjetas en una sola transacción
status: Accepted
date: 2026-12-12
author: platform-team
---

# 0213 — Alta de banco con sus cuentas y tarjetas en una sola transacción

## Contexto

El asistente de banco (#668) guardaba el banco al pulsar «Siguiente» en el primer paso y después
hacía una llamada por cada cuenta, tarjeta y préstamo. Cancelar dejaba un banco suelto, y un fallo a
mitad de camino dejaba el alta a medias, que al reintentar se duplicaba.

## Decisión

1. `POST /api/treasury/banks/onboard/` recibe el banco con `accounts` (corrientes) y `cards`, y
   `BankOnboardingService.onboard` los crea en una transacción. Cada cuenta se provisiona con
   `TreasuryProvisioningService`, igual que desde «Cuentas».
2. El error de una fila se devuelve con su nombre delante y no queda nada guardado.
3. Exige `treasury.add_bank` y `treasury.add_treasuryaccount`.
4. El asistente no guarda nada hasta confirmar y **deja de registrar préstamos**: eso es
   «Registrar Crédito», que ya tiene su formulario validado.

## Consecuencias

- `POST /treasury/banks/` y `/treasury/accounts/provision/` no cambian.
- El alta no rechaza un nombre de banco repetido, igual que antes.

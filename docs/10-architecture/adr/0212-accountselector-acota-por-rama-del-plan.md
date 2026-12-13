---
id: 0212
title: AccountSelector acota por rama del plan de cuentas
status: Accepted
date: 2026-12-12
author: frontend-team
---

# 0212 — AccountSelector acota por rama del plan de cuentas

**Enmienda:** [component-selectors.md](../../20-contracts/component-selectors.md) (§AccountSelector).

## Contexto

Las cajas y cuentas bancarias solo pueden vincularse a cuentas de «Efectivo y Equivalentes»
(`Account.CASH_GROUP_CODE`, validado en `TreasuryAccount.clean`). El selector solo filtraba por
`account_type`, así que ofrecía todos los activos y el rechazo llegaba al final del asistente (#668).

## Decisión

`AccountSelector` recibe `codePrefix?: string` y muestra solo las cuentas cuyo código empieza así,
la misma semántica que `Account.get_cash_pool_accounts()`. Se combina con `accountType`.
El código de la rama vive en la feature que impone la regla (`features/treasury/lib/cashPool.ts`),
no en el selector.

## Consecuencias

- El código `1.1.01` queda repetido en frontend y backend; si cambia en el backend hay que cambiarlo en ambos.
- Se descartó un filtro nuevo en la API de cuentas: el selector ya trae el plan completo y filtra en cliente.

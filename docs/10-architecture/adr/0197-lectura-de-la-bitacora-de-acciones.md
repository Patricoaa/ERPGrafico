---
id: 0197
title: Quién puede leer la bitácora de acciones
status: Accepted
date: 2026-12-08
author: core-team
---

# 0197 — Quién puede leer la bitácora de acciones

Issue #581. **Relacionado:** ADR-0104 (roles y bundles), ADR-0189 (permisos por excepción declarada).

## Contexto

`/api/core/action-logs/` solo exigía iniciar sesión: cualquier cuenta leía accesos, IP, intentos fallidos y
cambios de permisos. `/api/core/audit/global/`, que muestra los mismos registros, ya exigía
`core.view_actionlog`.

## Decisión

`list` y `retrieve` de `action-logs/` exigen `core.view_actionlog`.

## Consecuencias

- Entre los roles sembrados solo lo trae Administrador del sistema (bundle `core.security`), además de los
  superusuarios.
- Ruptura de API sin periodo paralelo (G48): la web no usa este endpoint, solo `audit/global/`.
- Quien tenga el permiso sigue viendo el texto escrito como usuario en los intentos de login fallidos.

## Alternativas

- Retirar el endpoint: menos superficie, pero rompe a un consumidor externo si existiera.
- Mostrar a cada usuario solo sus registros: nadie lo ha pedido.

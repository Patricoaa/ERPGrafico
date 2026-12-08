---
id: 0191
title: Quién puede leer las sesiones de caja
status: Accepted
date: 2026-12-08
author: core-team
---

# 0191 — Quién puede leer las sesiones de caja

Issue #575. **Relacionado:** ADR-0126 (informe X/Z en vivo), ADR-0169 (salida documental), ADR-0189.

## Contexto

La API de sesiones solo exigía iniciar sesión: cualquier cuenta leía las sesiones ajenas, su historial y,
anidados en la sesión, sus movimientos de tesorería. A la vez el PDF X/Z exigía `view_possession`, que el
rol Ventas no tiene.

## Decisión

1. `list`, `retrieve`, `summary`, `overview`, `activity` y `operators` exigen `treasury.view_possession`
   **o** `treasury.add_treasurymovement`. Quien opera la caja ve también las sesiones ajenas y cerradas.
2. `current` (solo la sesión propia) y `justify_options` (ADR-0128) siguen exigiendo solo autenticación.
3. El PDF de la sesión y su tópico en vivo admiten los mismos dos permisos. Se declara con
   `DocumentType.operator_permissions`. Reemplaza la regla «solo autenticado» del tópico de ADR-0126.
4. `operator_permissions` no alcanza a la ficha documental (`ref`, `relations`), la búsqueda ni los
   comentarios: siguen exigiendo el permiso de lectura del tipo.

## Consecuencias

- Pierden la lectura Bodega y Despacho, Contabilidad, RRHH, Producción, Jefatura de Producción y
  Administrador del sistema. La conservan Ventas, Administración y Finanzas, Tesorero, Gerencia y Auditor.
- Una cuenta sin ninguno de los dos que abra el punto de venta no puede listar sesiones; la interfaz aún no
  explica el motivo (#579).
- No hay permisos nuevos ni reasignación de roles.

## Alternativas

- Mostrar a quien opera solo las sesiones propias y las abiertas: obliga a filtrar datos además de exigir
  permiso, y se descartó al decidir que un cajero puede ver el historial.
- Dar `view_possession` al rol Ventas: habría que sincronizar roles y no cubre roles personalizados.

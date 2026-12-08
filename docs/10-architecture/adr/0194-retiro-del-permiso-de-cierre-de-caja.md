---
id: 0194
title: Cerrar la caja se decide por autoría; se retira close_possession
status: Accepted
date: 2026-12-08
author: core-team
---

# 0194 — Cerrar la caja se decide por autoría; se retira `close_possession`

Issue #576.

## Contexto

`POSSessionViewSet` declaraba `treasury.close_possession` para `close_session`, pero su `get_permissions`
no lo evaluaba. La regla aplicada es otra (#233): cierra quien abrió la sesión o un superusuario. Los roles
informaban un permiso sin efecto, y el test de permisos de negocio pasaba porque probaba
`StandardizedModelPermissions` por separado en lugar de preguntar a la vista.

## Decisión

1. Cierra una caja quien la abrió o un superusuario. En `MULTI` se evalúa contra el operador (ADR-0125).
2. Se retira `treasury.close_possession`: vista, paquete `treasury.payments`, registro y, con la migración
   `core.0024`, la fila del permiso, sus asignaciones y sus menciones en composiciones de rol.
3. El test de permisos de negocio evalúa `view.get_permissions()`.

## Consecuencias

- No cambia quién puede cerrar.
- La migración no se revierte con datos: volver atrás no recupera las asignaciones borradas.
- Un jefe que no sea superusuario no puede cerrar cajas ajenas. Si se quiere, es una función nueva, con un
  permiso en un paquete que los cajeros no tengan.

## Alternativas

- Exigir permiso y autoría: venía en el mismo paquete que el permiso de operar, así que no restringía casi
  nada y podía dejar sin cerrar a quien abrió.
- Permiso o autoría: cualquier cajero podría cerrar cajas ajenas, lo que #233 impidió.

---
id: 0193
title: Quien abrió una caja multiusuario puede identificarse para cerrarla
status: Accepted
date: 2026-12-08
author: core-team
---

# 0193 — Quien abrió una caja multiusuario puede identificarse para cerrarla

Issue #576. Ajusta el ADR-0125.

## Contexto

Cierra una sesión de caja quien la abrió o un superusuario (#233), y en `MULTI` la regla se evalúa contra
el operador identificado (ADR-0125). Pero solo era operador elegible quien tiene `sales.add_saleorder`,
mientras que abrir la caja exige `treasury.add_treasurymovement` (ADR-0189). Con los roles sembrados,
Tesorero y Administración y Finanzas podían abrir en `MULTI` y no cerrar: `identify_operator` respondía
400 y `close_session` 403.

## Decisión

1. Para el propósito `SESSION_CLOSE`, quien abrió la sesión es operador elegible aunque no cree ventas.
   Debe estar activo. Para los demás propósitos la elegibilidad no cambia.
2. `GET pos-sessions/{id}/operators/` recibe `purpose` y lista según él; sin `purpose`, la lista de venta.

## Consecuencias

- Las sesiones que ya estaban trabadas se pueden cerrar sin intervenir datos.
- En la lista de cierre siguen apareciendo operadores que recibirán 403 si no abrieron la sesión.
- El operador sigue siendo un registro de buena fe, sin secreto (ADR-0125, punto 7).
- El permiso `treasury.close_possession`, declarado y no aplicado, se retira en el ADR-0194.

## Alternativas

- Impedir abrir en `MULTI` a quien no sea operador: no rescata las sesiones abiertas ni cubre la pérdida
  del permiso de venta durante el turno.
- Hacerlo elegible para todo: figuraría como vendedor sin permiso de venta.

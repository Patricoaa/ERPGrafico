---
id: 0201
title: Cobrar en una caja exige pertenecer a ella
status: Accepted
date: 2026-12-09
author: core-team
---

# 0201 — Cobrar en una caja exige pertenecer a ella

Issue #578. Complementa [ADR-0189](0189-permisos-por-excepcion-declarada.md).

## Contexto

La venta y el cobro del POS aceptaban cualquier sesión de caja abierta indicada por el cliente
(`pos_session_id`) y comprobaban solo los permisos de venta o facturación. Un usuario sin relación con
una caja podía cargarle ventas y cobros, alterar sus totales y descuadrar su arqueo.

## Decisión

1. Puede operar una sesión quien tiene `treasury.add_treasurymovement` **y** la abrió o se unió a ella
   (`POSSessionDevice`). Los operadores identificados de una caja multiusuario actúan a través del
   dispositivo, que ya es miembro. El superusuario siempre puede.
2. La regla vive en un solo lugar: `POSService.user_can_operate` / `assert_can_operate`. La usan
   `SalesService._resolve_pos_session` (venta y cobro POS) y `BillingService.pos_checkout` (factura y pago).
3. Quien no cumple recibe **403** (`PermissionDenied`).

## Consecuencias

- Ruptura de API sin periodo paralelo (G48): un `pos_session_id` ajeno ya no se acepta.
- La cuenta del dispositivo necesita el permiso aunque no abra cajas. Lo traen Ventas, Administración y
  Finanzas y Tesorero (ADR-0189).
- Sin `pos_session_id`, la venta se resuelve a la sesión abierta del propio usuario, que ahora también exige
  el permiso.
- No cubre registrar pagos fuera del checkout POS que reciban una sesión por otra vía: hoy no existe ninguna.

## Alternativas

- Validar solo pertenencia: dejaba sin efecto ADR-0189 al cobrar.
- Validar en cada vista: duplicaba la regla y era fácil olvidarla en un flujo nuevo.

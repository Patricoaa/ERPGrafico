---
id: 0196
title: La sesión de caja envía una caja ligera y el listado no lleva movimientos
status: Accepted
date: 2026-12-08
author: core-team
---

# 0196 — Respuesta ligera de las sesiones de caja

Issue #592.

## Contexto

`GET pos-sessions/` anidaba en cada fila la caja completa (`POSTerminalSerializer`, con sus cuentas y
métodos de pago) y todos los movimientos de la sesión. Con cajas configuradas y dos movimientos por sesión
eran 19 consultas más por fila (I14). La web solo lee de la caja su identificación y el terminal de cobro,
y los movimientos solo desde la ficha, que pide el detalle.

## Decisión

1. `terminal_details`, en listado, detalle y respuestas de las acciones, es `{id, name, code, location,
   is_active, payment_terminal_device, payment_terminal_device_name}`.
2. El listado no incluye `cash_movements`. El detalle y las acciones sí.
3. La prueba de 1 contra N filas queda en el registro G43.

## Consecuencias

- Ruptura de API sin periodo paralelo (G48): la web no usaba lo retirado.
- Quien necesite las cuentas o métodos de la caja los pide a `pos-terminals/`.

## Alternativas

- Precargar todo el árbol: la caja anida cuentas con saldos, cupos y ajustes calculados por consulta;
  sería frágil y seguiría enviando datos que nadie lee.

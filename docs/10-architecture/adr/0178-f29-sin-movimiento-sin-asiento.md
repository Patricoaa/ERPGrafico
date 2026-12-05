---
id: 0178
title: Declaración F29 sin movimiento, registrada sin asiento
status: Accepted
date: 2026-12-05
author: core-team
---

# 0178 — Declaración F29 sin movimiento, registrada sin asiento

## Contexto

Registrar una declaración con todos los montos en cero creaba un asiento publicado sin apuntes (#480). La
condición de «registrada» y el bloqueo de edición dependían de tener asiento.

## Decisión

Si no hay apuntes que contabilizar no se crea asiento y la declaración se marca `no_movement`. Una
declaración está registrada si tiene fecha y, además, asiento o esa marca; en ambos casos queda bloqueada.
`no_movement` se expone en la API solo para lectura.

## Consecuencias

- El período puede cerrarse; no admite pagos porque no hay monto.
- Las declaraciones ya registradas no cambian. Los asientos vacíos creados antes siguen en la base.

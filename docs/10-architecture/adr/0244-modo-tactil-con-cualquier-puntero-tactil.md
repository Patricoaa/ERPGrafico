---
id: 0244
title: El modo táctil se activa con cualquier puntero táctil, también en teléfonos
status: Accepted
date: 2026-12-25
author: frontend-team
---

# 0244 — Modo táctil con cualquier puntero táctil

**Enmienda:** ADR-0142 (D5, eje de puntero) y `density-system.md`. **Origen:** hallazgo P2-19 de la auditoría UI/UX del 2026-12-24, épica #873.

## Contexto

El eje de puntero (`--k-input`, `--hit-min`, `--hit-role-min` y la variante `touch:`) se activaba solo con `pointer: coarse` **y** ancho ≥ 64rem (la prueba del antiguo `isTouchPOS`). En un teléfono (390 px) quedaba la escala compacta: 24 de los controles de OT y 19 de Contactos medían menos de 44 px, y a 1180 px 42 de 64 en OT (emulado).

## Decisión

El modo táctil sigue al puntero principal: `@media (pointer: coarse)`, sin condición de ancho. `data-input="mouse"` lo apaga en un subárbol y `data-input="touch"` lo fuerza, como antes. Un portátil con pantalla táctil conserva el ratón como puntero principal (`pointer: fine`) y no cambia.

## Consecuencias

- En teléfonos los controles con rol de altura (`h-control-*`) suben a 48 px y el dial a 1,125: las pantallas se ven más amplias y exigen más desplazamiento. Es el costo de que se puedan tocar.
- Las pruebas de contrato (`density-controls`, `typography`) fijan la nueva condición.
- Las pantallas que usaban el ancho como proxy de «tablet» deben revisar el diseño a 390 px (tarea P2-7, acciones a 390 px).

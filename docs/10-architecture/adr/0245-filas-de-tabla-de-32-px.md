---
id: 0245
title: Las filas de tabla miden 32 px con una línea de texto
status: Accepted
date: 2026-12-25
author: frontend-team
---

# 0245 — Filas de tabla de 32 px

**Enmienda:** ADR-0142 y `density-system.md` §2. **Origen:** hallazgo P2-2 de la auditoría UI/UX del 2026-12-24, épica #873.

## Contexto

A 1366 px caben 6-7 órdenes de trabajo y 8 movimientos: las filas miden 45-56 px. Una operación de mostrador o de oficina compara muchas filas; cada fila de más reduce el desplazamiento.

## Decisión

`--table-cell-py` baja de `u × 2` a `u × 1.5` y `--table-header-h` de `u × 9` a `u × 8`. Con una línea de texto de 20 px la fila mide 32 px (36 px en cómodo y 36 px × 1,125 en táctil, porque los tokens siguen derivándose de `--u`). Las celdas de dos líneas o con insignias altas siguen creciendo por contenido. `.table-comfortable` conserva `0.75rem`.

## Consecuencias

- Caben ~25 % más filas por pantalla en modo compacto.
- Quien necesite aire declara `.table-comfortable` o `data-density="comfortable"`.
- No se cambia la escala fluida de tipografía: sigue pendiente decidir si se limita a 1366 px.

---
id: 0245
title: Alturas reales de las filas de tabla (padding de 6 px)
status: Accepted
date: 2026-12-25
author: frontend-team
---

# 0245 — Alturas reales de las filas de tabla

**Enmienda:** ADR-0142 y `density-system.md` §2. **Origen:** hallazgo P2-2 de la auditoría UI/UX del 2026-12-24, épica #873.

## Contexto

A 1366 px caben 6-7 órdenes de trabajo y 8 movimientos: las filas miden 45-56 px. Una operación de mostrador o de oficina compara muchas filas; cada fila de más reduce el desplazamiento.

## Decisión

`--table-cell-py` baja de `u × 2` a `u × 1.5` y `--table-header-h` de `u × 9` a `u × 8`. El padding vertical de la celda mide 6 px. La altura de la fila es ese padding más el contenido más alto, así que la cifra «32 px» de la primera redacción solo vale para una línea de texto de 20 px sin controles. Las celdas de dos líneas o con insignias altas siguen creciendo por contenido. `.table-comfortable` conserva `0.75rem`.

## Alturas medidas en stg (2026-12-26)

Medidas en `/production/orders` con la escala compacta:

| Fila | Contenido más alto | Altura |
|---|---|---|
| Una línea de texto, sin botones | 16-20 px | 32-34 px |
| Una línea con botón de acciones | botón de 28 px | 40 px |
| Dos líneas (título + subtítulo, 16 px de interlineado cada una) | 33 px | 49 px |

La cabecera mide 37 px. El objetivo de 32 px por fila no se alcanza en tablas con botón de acciones ni con celdas de dos líneas, y no se promete. Reducir esos botones a 20 px visuales con área táctil mayor, o mover los subtítulos a un tooltip, cambiaría el aspecto de todas las tablas: queda como opción, a decidir si la densidad molesta en uso real.

## Consecuencias

- El padding de 6 px recorta 4 px por fila frente a los 8 px anteriores; la ganancia real es de ~8 %, no de ~25 %.
- Quien necesite aire declara `.table-comfortable` o `data-density="comfortable"`.
- No se cambia la escala fluida de tipografía: sigue pendiente decidir si se limita a 1366 px.

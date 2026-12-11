---
id: 0207
title: Estado por excepción — variante `quiet` de StatusBadge y opción `emphasis` del kind `status`
status: Proposed
date: 2026-12-11
author: frontend-team
---

# 0207 — Estado por excepción

**Relacionado:** ADR-0087 (entity-view), ADR-0075 (movimiento), I7 (StatusBadge es el único renderer de estados), `audit/tablas-kinds-v2-sistema.html` (principio 4, «estado por excepción»).

## Contexto

En una lista donde casi todas las filas están en un estado completado («Confirmado», «Contabilizado»), la píldora verde con relleno se repite en cada fila y esconde la fila que sí pide acción. El estado deja de informar por exceso.

`StatusBadge` no tiene una variante silenciosa. La que parece serlo, `variant="dot"` (`Badge.Dot`), es un indicador «en vivo»: su punto lleva `animate-pulse`, no tiene ningún consumidor y una columna entera de puntos pulsando es ruido de movimiento (ADR-0075).

## Decisión

1. **`StatusBadge` gana `variant="quiet"`** (`Badge.Quiet`): punto fijo de 6 px (color del intent, sin animación) y el texto en tono de primer plano. Sin relleno. Sigue siendo `StatusBadge` (I7): no es otro renderer.
2. **El kind `status` gana la opción `emphasis: "exception"`.** Con ella, un estado cuyo intent resuelto es `warning` o `destructive` mantiene la píldora con relleno; todos los demás se dibujan en silencio. El intent sale de `value.intent` o, si falta, de `resolveStatus(value.status)`.
3. **Apagada por defecto.** Ninguna entidad cambia salvo que la declare. Se encendió en `journalEntry.status`, `payroll.status`, `saleDelivery.status` y `purchaseReceipt.status`, listas donde casi todas las filas están completadas.
4. `format`, orden y exportación no cambian: el texto es la etiqueta de siempre.

**Cuándo usarlo:** columnas de estado de documentos donde un estado completado domina. **Cuándo no:** cuando los estados se reparten parejo (todos importan: p. ej. el estado de una conciliación) o cuando el estado es la identidad de la fila.

## Consecuencias

- Un estado silencioso pierde el color de fondo: su significado debe seguir legible por el texto y el punto (AX-7, no solo color).
- `Badge.Dot` queda como está.
- Contrato `component-entity-view.md` actualizado (fila `status`).

## Alternativas descartadas

- Usar `variant="dot"`: pulsa.
- Decidir el relleno por entidad con una función en vez de por intent: reintroduce lógica opaca en la declaración (I13).

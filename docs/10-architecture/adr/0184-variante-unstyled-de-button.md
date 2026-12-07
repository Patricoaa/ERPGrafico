---
id: 0184
title: Variante sin estilos de Button
status: Accepted
date: 2026-12-07
author: core-team
---

# 0184 — Variante sin estilos de Button

## Contexto

La regla ESLint contra `<button>` nativo dejaba 20 advertencias (issue #495) en filas seleccionables,
cabeceras plegables, anillos de selección, navegación y controles dentro de un campo. Ninguno es un botón de
acción, y todas las variantes de `Button` imponen altura, color, centrado y tipografía.

## Decisión

1. `Button` gana `variant="unstyled"`: devuelve el elemento con las props recibidas, sin clases, `data-*`
   ni `type` añadidos. El DOM es el mismo que el de `<button>`.
2. Solo para controles que no son acciones. Las acciones siguen en la Capa 2 o en las variantes con estilo.
3. `typography/token-first` no trata `unstyled` como botón de acción (no le exige el peso de la escala).

## Consecuencias

- Sin cambio visual ni de comportamiento en los elementos migrados.
- La regla contra `<button>` nativo puede pasar a `error` en el cierre de #495.
- La migración no mejora por sí sola accesibilidad ni consistencia de esos controles.
- Riesgo: usar `unstyled` para pintar una acción a mano. Lo cubre la revisión de PR.

## Alternativas consideradas

- Pasarlos a las variantes existentes anulando clases: riesgo de regresión visual en cada uno.
- Permitir `<button>` nativo en la regla: debilita la norma para todos los casos.

## Referencias

- `docs/20-contracts/component-button.md`
- Issue #495

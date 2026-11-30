---
id: 0165
title: La presentación de una colección es un toggle group segmentado y las columnas tienen su propio desplegable
status: Accepted
date: 2026-11-29
author: frontend-team
---

# 0165 — Presentación como toggle group y columnas aparte

**Relacionado:** ADR-0158 §10 (barra de colección: `DisplayMenu`); [component-collection-toolbar.md](../../20-contracts/component-collection-toolbar.md) §1, §2 y §5.5.

## Contexto

ADR-0158 juntó en un popover «Vista» dos cosas distintas: la presentación (tabla, tarjetas, kanban…) y las columnas visibles. Cambiar de presentación, que es la acción frecuente, costaba dos clics y escondía las opciones; las columnas, que se ajustan pocas veces, compartían el mismo botón.

## Decisión

1. **`LayoutToggle`:** la presentación es un toggle group segmentado de íconos, siempre visible en la barra cuando la entidad tiene más de un layout. Siempre hay un layout elegido.
2. **`ColumnsMenu`:** las columnas visibles van en su propio desplegable «Columnas», cuyo valor es el número de columnas ocultas.
3. **Variante `segmented`** de `ToggleGroup` (`components/ui`): marco único con las opciones dentro; la elegida se resalta. La usan la barra y el modo del precio base (ADR-0164), para que todo selector de opción única excluyente se vea igual.
4. En pantallas < `md` no cambia nada: ambos siguen dentro de «Ajustes».

Se retira `DisplayMenu`; `DisplayMenuBody` queda solo para «Ajustes».

## Consecuencias

- Un clic para cambiar de presentación y las opciones a la vista.
- La barra gana un control más en escritorio; con un solo layout el toggle no aparece.

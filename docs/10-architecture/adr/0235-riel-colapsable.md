---
id: 0235
title: Riel de módulos colapsable y etiquetas cortas
status: Proposed
date: 2026-12-19
author: fullstack-team
---

# 0235 — Riel de módulos colapsable y etiquetas cortas

## Contexto

El panel de `w-56` ocupa el 22 % del ancho a 1024 px, trunca varios nombres incluso a 1440 px y repite «Catálogo de Productos» como grupo y como vista. Enmienda a ADR-0162.

## Decisión

- El panel puede colapsarse a `w-14` con su botón o Ctrl/⌘ B (se ignora mientras se escribe). Parte colapsado; la preferencia vive en `localStorage` (`erp.rail.collapsed`). El drawer móvil no se colapsa.
- Colapsado, cada módulo abre sus vistas en un panel flotante al pasar el puntero, con clic o teclado.
- `rail-labels.ts` acorta solo lo que se ve en el riel; el nombre completo queda como `title` y en los títulos de página.

## Consecuencias

- Sigue habiendo una sola columna: no vuelve el doble riel que ADR-0162 eliminó.
- Una vista nueva con nombre largo debe añadir su etiqueta corta.
- El servidor no conoce la preferencia y dibuja el riel colapsado: quien lo expandió lo ve colapsado un instante al cargar.

## Alternativas consideradas

- Ensanchar el panel: quita contenido.
- Cambiar `label` en `lib/navigation`: cambiaría también otros lugares que lo usan.

## Referencias

ADR-0079 · ADR-0162 · `docs/20-contracts/module-layout-navigation.md`

---
id: 0252
title: Un drawer abierto desde un modal se ancla a la pantalla
status: Proposed
date: 2026-12-26
author: core-team
---

# 0252 — Un drawer abierto desde un modal se ancla a la pantalla

**Relacionado:** ADR-0153 (ámbito de drawers), ADR-0170 (marco `EntityDrawer`), ADR-0220 (wizard de compra en modal).

## Contexto

`Drawer` se ancla por defecto a `#main-content` (`boundary="embedded"`) y los modales flotan en `body`. Un drawer abierto desde un modal quedaba debajo de él: «Nuevo producto» en el wizard de compra no se veía. Cada llamador debía recordar `boundary="screen"`.

## Decisión

- `DialogContent` provee `DrawerScopeContext` con `boundary: "screen"` y `showOverlay: true`. Todo drawer de su subárbol se ancla a `body`, con velo, por encima del modal.
- `DrawerScopeValue` admite `showOverlay`. Las props explícitas del drawer siguen ganando, y un `DrawerScope` más interno (POS, conciliación) reemplaza al del modal.
- `DialogContent` restablece `PersistentPanelContext`: lo que se abre dentro de un modal no es el panel de una pestaña, aunque el modal sí se haya abierto desde una.
- `GenericWizard` deja de fijar `drawerBoundary="embedded"`: sin la prop, hereda el ámbito.

## Consecuencias

- Los selectores que crean registros no necesitan saber si están dentro de un modal.
- Un `boundary="embedded"` explícito dentro de un modal sigue quedando debajo: no usarlo ahí.

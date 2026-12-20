---
id: 0234
title: La OT es un modal y no ocupa pestaña
status: Proposed
date: 2026-12-19
author: fullstack-team
---

# 0234 — La OT es un modal y no ocupa pestaña

## Contexto

El asistente de la OT usa `asDialog` (tamaño `3xl`, ADR-0231): se dibuja sobre el riel y la barra. Aun así se registraba como pestaña, que quedaba tapada, y un clic en el fondo cerraba el modal y la pestaña. Contradecía §2.1.1 del contrato de navegación.

## Decisión

- `EntityMetadata.presentation: 'modal'` marca las fichas que `openEntity` y `?open=` muestran como modal, sin pestaña. Hoy solo `production.workorder`, también en creación.
- Un clic en el fondo no la cierra; se sale con ✕ o Esc, con las guardas de borrador y de cambios sin guardar.
- Si desde la OT se abre otro documento, el modal se oculta y reaparece al cerrar esa pestaña. Cambiar de pestaña a mano lo descarta.

## Consecuencias

- No se pueden tener dos OT abiertas en paralelo ni volver a una desde la barra.
- El modal que reaparece se monta de nuevo: no conserva el paso que se estaba mirando.

## Alternativas consideradas

- Que la OT ocupe la pestaña como los demás documentos: rechazada; el asistente se diseñó como modal.

## Referencias

ADR-0101 · ADR-0152 · ADR-0231 · `docs/20-contracts/module-layout-navigation.md` §2.1.1

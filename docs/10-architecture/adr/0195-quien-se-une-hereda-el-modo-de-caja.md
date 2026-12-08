---
id: 0195
title: Quien se une a una caja hereda el modo de quien la abrió
status: Accepted
date: 2026-12-08
author: core-team
---

# 0195 — Quien se une a una caja hereda el modo de quien la abrió

Issue #590. Ajusta el punto 1 del ADR-0125.

## Contexto

El ADR-0125 hacía que cada dispositivo eligiera su modo al abrir o al unirse. El rediseño a pantalla
completa quitó la pregunta al unirse, anunció «el modo que eligió quien la abrió» y enviaba `my_mode`, que
es el del equipo que consulta: un equipo nuevo quedaba siempre en `SINGLE` y registraba movimientos sin
identificar operador.

## Decisión

1. Quien abre elige el modo (`open_session`). Quien se une lo hereda: lo asigna el servidor.
2. `POST pos-sessions/{id}/join_session/` no recibe `mode`; si llega, se ignora.
3. La sesión expone `opener_mode` (solo lectura) para anunciarlo antes de unirse.
4. El modo sigue guardado por dispositivo (`POSSessionDevice`).

## Consecuencias

- Una caja `MULTI` exige operador en todos los equipos que se unen.
- Una misma caja ya no puede combinar un equipo `SINGLE` y otro `MULTI`.
- Los equipos unidos antes conservan su modo hasta volver a unirse. Sin migración.
- Ya no se puede cambiar el modo de un equipo uniéndose de nuevo con otro.

## Alternativas

- Preguntar el modo al unirse (ADR-0125 original): descartado por el dueño del producto.
- Que la pantalla envíe `opener_mode`: dejaría la regla en manos del cliente.

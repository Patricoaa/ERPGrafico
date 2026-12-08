---
id: 0190
title: Controles automáticos para G11, G31, G43 y G47
status: Accepted
date: 2026-12-08
author: core-team
---

# 0190 — Controles automáticos para G11, G31, G43 y G47

Issue #490. Relacionado: ADR-0189 (G40), ADR-0185.

## Contexto

De las reglas `sin-verificar` se automatizan las que fallan caro o cuyo control casi no cuesta; el resto
sigue en revisión humana.

## Decisión

1. **G31 / I4** cambia de texto: la capa de datos incluye `features/**/api.ts`, `api/*` y `hooks/*`,
   `/hooks/*` y `lib/*`; importar solo los nombres `AUTH_*_EVENT` se permite en cualquier parte. La regla
   `data-layer/no-api-outside` cubre todo el frontend, salvo los tests.
2. **G11**: `component-naming-suffix` rechaza `FormModal` y `FormDrawer`. `PaymentFormDrawer` y
   `JournalEntryFormDrawer` pasan a `PaymentEditDrawer` y `JournalEntryEditDrawer`.
3. **G43**: cada listado apunta a su prueba de 1 contra N filas o está en una lista de pendientes que solo
   se achica (hoy 5 cubiertos y 78 pendientes).
4. **G47**: en pytest, guardar una fecha sin zona horaria es un error.

## Consecuencias

`verificada` no significa cubierta por completo:

- G11 no comprueba que el sufijo coincida con la superficie real.
- G31 no ve `require()` ni archivos `.js`.
- G43 no obliga a cubrir un listado pendiente que se modifica, no juzga los datos de la prueba, no mira
  las consultas dentro de serializadores ni las acciones propias que devuelven filas, y el tope no impide
  cambiar un pendiente por otro en la misma PR.
- G47 solo ve el código que las pruebas ejecutan (un `except Exception` amplio puede tragarse el error);
  el formato ISO de la respuesta no se comprueba.

Al llevar los accesos de `TreasuryAccountDrawer` a la capa de datos se corrigió un error previo: leía la
respuesta paginada como lista y nunca mostraba la línea de crédito existente.

## Alternativas

- Buscar consultas en los serializadores por texto: da sobre todo falsas alarmas.
- Exigir ya la prueba a todos los listados: bloquearía por deuda heredada.

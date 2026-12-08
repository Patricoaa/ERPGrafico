---
id: 0186
title: El alta manual de asientos se valida en el servidor
status: Accepted
date: 2026-12-07
author: core-team
---

# 0186 — El alta manual de asientos se valida en el servidor

## Contexto

La validación de montos, cuadre y estado de un asiento manual estaba solo en el formulario web; el endpoint
guardaba lo que recibía (#561).

## Decisión

`POST` y `PATCH /api/accounting/entries/` escriben a través de `JournalEntryWriteSerializer`, que solo acepta
`date`, `description`, `reference` e `items`. Cada línea exige una cuenta seleccionable, montos enteros no
negativos y un solo lado. El asiento nace en borrador y con `is_manual = true`; publicar sigue siendo
`post_entry`, que es donde se exige el cuadre.

## Consecuencias

- Los demás campos que envíe un cliente se ignoran, sin error.
- Los rechazos usan el formato de error estándar de la API.
- Un borrador puede quedar descuadrado; no se puede publicar así.
- No cambia `JournalEntryService.create_entry`, que usan los procesos automáticos, ni hay migración.

---
id: 0222
title: Registro por documento de la importación RCV y códigos RCV / IRCV
status: Proposed
date: 2026-12-14
author: frontend-team
---

# 0222 — Registro por documento de la importación RCV

**Relacionado:** ADR-0139 (cuadre RCV), ADR-0168 (navegador de documentos), ADR-0170 (marco `EntityDrawer`), PR #752 (lo mismo para terminal de cobro).

## Contexto

`RCVDocument` solo recuerda la primera y la última importación que lo trajo, así que la ficha de una importación no podía decir qué documentos trajo ni qué hizo con cada uno. Además `updated_count` contaba todo documento ya existente, hubiera cambiado o no. Documentos e importaciones no tenían código propio y el folio se repite entre emisores.

## Decisión

- Tabla `RCVImportDocument` (importación, documento, resultado `CREATED` / `UPDATED` / `UNCHANGED` / `MISSING`), escrita por `apply_report` en la misma transacción.
- `GET /api/accounting/rcv-imports/{id}/documents/`, paginado y filtrable por `outcome`.
- `display_id`: `RCV-{id}` para documentos e `IRCV-{id}` para importaciones.
- `updated_count` cuenta solo los documentos que cambiaron (período, datos mapeados o que reaparecen).
- La ficha de la importación separa «Resumen» y «Detalle»; la del documento suma «Relaciones» (cuadre e importaciones).

## Consecuencias

- Una fila por documento y por importación: la tabla crece con cada reimportación del mismo período.
- Sin relleno histórico: las importaciones anteriores muestran «Sin registro por documento».
- El `updated_count` de las importaciones antiguas conserva el significado anterior.

---
id: 0225
title: Se retiran los lotes de terminal (TerminalBatch); los abonos los reemplazan
status: Proposed
date: 2026-12-15
author: fullstack-team
---

# 0225 — Se retiran los lotes de terminal (`TerminalBatch`)

**Relacionado:** issue #751, ADR-0224 (abonos de terminal semiautomáticos), fase 4. **Cambia contrato:** API de tesorería (se retira `terminal-batches/`), serializador de movimientos y conciliación bancaria.

## Contexto

El lote de terminal se registraba a mano: bruto, comisión y neto tipeados, y las ventas elegidas una por una. ADR-0224 lo reemplazó por abonos armados desde las ventas que informa TUU, que se confirman contra el banco (fase 2), se corrigen en la mesa de ajustes (fase 3) y se facturan cada mes (fase 4). Con la factura mensual desde abonos, el lote ya no tiene función. Todos los lotes existentes son datos de prueba.

Al retirarlo apareció que su camino de conciliación ya no funcionaba: el panel enviaba `batch_ids`, pero `create_match_group_from_request` no los leía y exige `payment_ids`, así que conciliar un lote sugerido fallaba siempre.

## Decisión

1. Se borran el modelo `TerminalBatch`, su historial y `TreasuryMovement.terminal_batch` (migración `treasury.0120`). Las tablas se eliminan con sus filas, sin migrar a abonos.
2. Se retiran la API `terminal-batches/` (CRUD y `generate_invoice/`), `TerminalBatchService`, su serializador, admin, imprimible (`LOT-`), relaciones y la sugerencia de lotes en la conciliación (`_suggest_batches`, `batch_ids`, `batches` en los datos del grupo).
3. El serializador de movimientos deja de exponer `terminal_batch`, `terminal_batch_id` y `terminal_batch_display`; el nombre de la contraparte ya no agrega «(Lote: …)».
4. En el frontend se retiran la pestaña «Lotes», su drawer, sus modales (lote y factura mensual por lotes) y sus hooks; la conciliación ya no conoce lotes.
5. El registro de auditoría de configuración lista los abonos (`terminal_settlement`) en lugar de los lotes.

## Consecuencias

- La migración no se revierte con datos: volver atrás recrea las tablas vacías.
- Los asientos y movimientos que crearon los lotes de prueba quedan como estaban, sin vínculo al lote.
- Se pierde el PDF del lote; el abono no tiene imprimible propio todavía.
- Los ingresos de abonos se concilian como cualquier movimiento (ADR-0224, fase 3).

## Alternativas consideradas

- Ocultar la pestaña y dejar el modelo de solo lectura: conserva código muerto y un camino de conciliación roto.
- Migrar los lotes a abonos: son datos de prueba.

---
id: 0269
title: Mostrar qué afecta anular una OT antes de confirmarlo
status: Accepted
date: 2026-12-29
author: core-team
---

# 0269 — Impacto de anular una OT

Issue #999. Exigido por I12: cambia la respuesta de una ruta y un componente compartido.

## Contexto

Anular una OT cancela sus órdenes de compra y cierra sus tareas, pero la confirmación no lo detallaba. `annul_impact` ya existía sin pantalla, y no explicaba todos los motivos por los que el servidor rechaza la anulación.

## Decisión

- `WorkOrderService.annul_blocked_reason` es la única regla de bloqueo. La usan la anulación y `annul_impact`.
- `annul_impact` responde `blocked_reason` (texto o `null`), `purchase_orders_affected` y `open_tasks_count`. Se retiran `is_cancellable`, `cancellation_limit_stage` y `has_consumptions`: nadie los leía y `blocked_reason` los resume.
- Bloquea también una OC que `cancel_purchase_order` rechazaría: antes el error aparecía recién al confirmar.
- `AnnulWorkOrderModal` (barrel de producción) es la única confirmación para anular una OT: lista, asistente y ficha del pedido.
- En `ActionConfirmModal`, `disabled` bloquea solo la confirmación. El botón para volver queda siempre disponible, salvo mientras se ejecuta la acción.

## Consecuencias

- Si la consulta falla, se avisa y se permite seguir: el servidor vuelve a validar al anular.
- El motivo de la anulación pasa también a las OC. Sin él, una OC confirmada no se podía cancelar y la OT no se podía anular.

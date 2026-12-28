---
id: 0262
title: La bandeja solo abre registros y muestra su código; la decisión se toma en lo que abre
status: Proposed
date: 2026-12-28
author: core-team
---

# 0262 — Bandeja: tarjeta única y código del registro

## Contexto

En la Bandeja de Entrada, las aprobaciones llevaban botones propios (Rechazar, Aprobar, Revisar OT) y las tareas no. El código del registro se armaba en el navegador a partir del tipo de tarea (`OT #12`), distinto del formato del resto de la aplicación (`OT-12`), y los avisos no lo mostraban porque la API solo entregaba `{label, id}`.

## Decisión

1. **Tarjeta única.** Tareas, aprobaciones y avisos usan `InboxCard`. Toda la tarjeta es el vínculo y no lleva acciones.
2. **Código del registro.** `tasks/` y `notifications/` entregan en la lista `target: {label, id, display_id, reference}`, y también el aviso en vivo. `display_id` es el del modelo (`OCS-4`) y se muestra con `EntityBadge`. Lo resuelve `workflow.selectors.attach_targets` con una consulta por tipo de registro, no por fila. Si el registro ya no existe, faltan ambos y no hay insignia.
   `reference` ayuda a reconocer el registro y va junto a la insignia: el cliente de una OV u OT, el proveedor de una OCS, el banco de un crédito, el nombre de un contacto o producto. Sale de la contraparte declarada en `DocumentType` y, si no la hay, de otra FK del registro (`core.documents.refs.reference_for`). Es `null` si la persona no puede ver ese tipo de registro.
3. **La OT decide su etapa.** «Rechazar…», con motivo obligatorio, pasa a la sección Aprobación de la OT. Enmienda el punto 2 de ADR-0229 («desde la bandeja solo se rechaza»).
4. **El crédito del POS tiene ficha.** La venta aún no existe, así que no hay documento que abrir: la tarjeta abre `CreditApprovalModal`, con los montos, Aprobar y Rechazar. Su `target` es el cliente.

## Consecuencias

- El cambio de API es aditivo y no requiere migración. Los endpoints de decisión no cambian.
- Aprobar un crédito pide un clic más, a cambio de ver los montos antes de decidir.
- `target` es `null` en las tareas sin registro (F29, cierre de período), en el detalle de una tarea y en las tareas anidadas de una OT.
- `OT_CREATION_FAILED` abre la orden de venta, que es su registro; antes el navegador abría una OT con el id de la venta.

## Alternativas descartadas

- **Quitar los botones sin más:** la bandeja era el único lugar para aprobar un crédito del POS y para rechazar una etapa de OT.
- **Guardar `display_id` en `data` al crear el aviso:** deja sin código a los avisos existentes y congela el de un documento que todavía no tiene número.

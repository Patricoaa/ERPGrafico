---
id: 0256
title: Un documento registrado desde el SII lleva su fecha de emisión
status: Proposed
date: 2026-12-27
author: core-team
---

# 0256 — Fecha del documento del SII

**Relacionado:** ADR-0140 (fecha del borrador y su asiento), ADR-0255 (notas en modal).

## Contexto

Al elegir un documento del SII se copiaba el folio, pero la fecha quedaba en la de hoy y no había campo para cambiarla. Una nota de noviembre registrada en diciembre entraba al F29 de diciembre, y el cuadre no lo advertía. Además, registrar una factura desde la orden vinculaba el borrador antes de confirmarlo; un borrador no entra al cuadre y el servidor lo rechazaba siempre.

## Decisión

- Con `fiscal_match_id`, el servidor toma la fecha de emisión del registro del SII (`picked_document_date`) e ignora la que envía la pantalla. Vale para venta, compra, notas y `invoices/{id}/confirm/`, que ahora acepta ese campo.
- También en compras: el crédito de IVA queda en el mes de emisión.
- Si la fecha cae en un período tributario o contable cerrado, el registro se bloquea con la fecha y el motivo. La pantalla lo avisa al elegir el documento.
- El pago hecho en el mismo asistente lleva la fecha de hoy, no la de emisión.
- `confirm` vincula después de confirmar. Un vínculo fallido no impide el registro: la respuesta trae `fiscal_link_failed` y la pantalla avisa.
- Lo que solo se registra desde el SII pide elegir un documento o dejarlo para después, no un adjunto que no está en pantalla.

## Consecuencias

- Una compra recibida después de cerrar su mes no se puede registrar desde el SII sin reabrir el período.

## Alternativas consideradas

- Usar el mes de registro en compras: rechazada por el dueño del producto.
- Pasar al mes abierto cuando el período está cerrado: rechazada; cambiaría la fecha tributaria sin que se note.

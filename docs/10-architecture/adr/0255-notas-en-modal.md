---
id: 0255
title: El asistente de NC/ND es un modal y busca en el SII por el tipo de la nota
status: Proposed
date: 2026-12-27
author: core-team
---

# 0255 — El asistente de NC/ND es un modal

**Relacionado:** ADR-0143 (asistente de notas), ADR-0220 (compra en modal), ADR-0234 (OT sin pestaña).

## Contexto

La compra ya era un modal; la nota seguía como `Drawer` en una pestaña propia. Además, el paso de registro buscaba en el SII con la factura **origen**: ofrecía facturas y, al elegir una, vinculaba esa factura en vez de la nota. El asistente se comportaba siempre como venta, aunque la nota viniera de una OC, y el servidor ignoraba el documento elegido.

## Decisión

- `UnifiedNoteWizard` usa `BaseModal` (`size="full"`, `variant="wizard"`, `asDialog`) + `DrawerLayout`, con `border-b` en el encabezado y `border-t` en el pie, igual que `PurchaseCheckoutWizard`. Un clic fuera no lo cierra.
- `openNoteWizard` lo monta como modal global, encima de lo abierto, también en el POS. Desaparece el tipo de pestaña `note`.
- El modo (venta o compra) sale de `is_sale_document` de la factura origen, no de quien abre el asistente. Decide textos («Emitir» / «Registrar»), medios de pago y sentido de la búsqueda.
- La búsqueda usa el tipo de la nota (61 o 56) y su sentido. RUT y monto solo ordenan.
- Al crear la nota se vincula el grupo elegido (`link_picked_group`, común a venta, compra y notas). Si el vínculo falla, la nota se crea igual y queda un aviso en el registro del servidor.
- El pago usa el servicio de OC y OV (`PaymentOrchestrator`, `create_card_purchase`): admite cheque, cuotas, pago parcial y varios medios (`payment_data.payments`). La tarjeta propia no recibe dinero, y el cheque en cartera no sirve para devolver a un cliente. Un cheque propio queda ligado al documento que paga, también en una OC; anularlo lo reabre.
- Reemplaza a ADR-0143 en la superficie y la pestaña; el hook sigue siendo la única fuente del paso.

## Consecuencias

- Una nota a medias ya no se puede dejar en una pestaña mientras se consulta otra pantalla.

## Alternativas consideradas

- Conservar la pestaña con aspecto de modal: rechazada; taparía la barra de pestañas (ADR-0234).
- Filtrar en el navegador: rechazada; la paginación es del servidor.

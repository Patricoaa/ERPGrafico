# Asistentes de OC y NC/ND: modal común y filtro de documentos del SII

**Estado:** aprobado por el usuario el 2026-12-27.

## Intención

Que los asistentes de OC y de NC/ND se vean y se abran igual, y que al registrar una nota solo se ofrezcan documentos del SII de ese tipo y sentido, para no asociar el documento equivocado.

## Problemas actuales

- El modal de OC no tiene borde bajo el encabezado ni sobre el pie.
- NC/ND es un `Drawer` que ocupa una pestaña del espacio de trabajo (ADR-0143).
- `NoteRegistrationStep` pasa al selector el `invoiceId` de la factura **original**: el backend toma de ella tipo y sentido (muestra facturas) y, al elegir, vincula esa factura en vez de la nota.
- `OrderNoteWizard` fija `mode="sales"`, también para notas de una OC.
- El adaptador lee `customer_tax_id`/`tax_id`; la API entrega `partner_tax_id`: el RUT nunca llega. El contexto manda `total` y el tipo espera `amount`: el monto tampoco.
- `note_checkout_service` ignora `fiscal_match_id`: la nota no queda vinculada.

## Diseño

1. **Bordes:** `border-b` en el encabezado y `border-t` en el pie de los modales de OC y NC/ND.
2. **Modal:** NC/ND usa `BaseModal` (`size="full"`, `variant="wizard"`, `asDialog`) + `DrawerLayout`, como la OC, también en el POS. Un clic fuera no lo cierra. Deja de ser pestaña.
3. **Filtro:** NC = 61, ND = 56; sentido `sale` o `purchase` según la factura de origen (`is_sale_document`). RUT y monto solo ordenan.
4. **Compras:** textos («Registrar») y medios de pago de compra.
5. **Vínculo:** al finalizar, la nota se une al grupo del SII elegido, como en la OC.

## Fuera de alcance

- Bordes en los demás asistentes.
- Conservar una nota a medias mientras se consulta otra pantalla: se pierde, aceptado.

## Enfoques

- **Modal como la OC (elegido):** una sola forma de asistente; pierde la pestaña.
- **Pestaña con aspecto de modal:** taparía la barra de pestañas, el problema que corrigió ADR-0234.
- **Filtrar solo en el navegador:** rechazado; la paginación es del servidor y seguiría vinculando la factura original.

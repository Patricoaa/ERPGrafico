---
id: 0224
title: Abonos de terminal semiautomáticos, agrupados por ID de abono
status: Proposed
date: 2026-12-15
author: fullstack-team
---

# 0224 — Abonos de terminal semiautomáticos

**Relacionado:** issue #751 (separado de #545), ADR-0138/0139 (cuadre fiscal con TUU), #528 (pagos parciales). **Cambia contrato:** API de tesorería (`terminal-settlements/` nueva; campos nuevos en `terminal-sales/`; `TerminalSale.payment_type` cambia de origen) y glosario.

## Contexto

El «lote» (`TerminalBatch`) se registra a mano: el usuario tipea bruto, comisión y neto, y elige un método de depósito aunque el proveedor ya tenga uno. TUU entrega por venta el ID de abono, la comisión y la fecha de abono (`TerminalSale`), pero `TerminalSale.settlement_id` es un texto suelto y el normalizador conserva solo la primera conciliación (`recs[0]`). Una venta en cuotas trae varias conciliaciones, cada una con su ID y su fecha.

Los lotes registrados hasta hoy son datos de prueba: no hay nada que migrar.

### Hechos verificados con datos reales (staging y portal de TUU, diciembre 2026)

- `reconciliations[].amount` es el **bruto** de la venta (igual a `totalAmount`).
- `amountCommission` (`TerminalSale.commission_amount`) **incluye el IVA**. Venta 600081514726 de $1.600: el portal muestra CMI $78 + IVA $15 = $93 y abono $1.507; staging la tiene con comisión 93 y neto 1507.
- El depósito descuenta la comisión con IVA: el abono 21041687 depositó $286.988 = bruto $291.120 − Σ comisiones $4.132.
- El reporte de sucursal clasifica por la tarjeta (`transactionType`: una tarjeta internacional llega como `CREDIT` o `PREPAID`), pero TUU cobra y factura esas ventas como débito, igual que el reporte general (`typeTransaction`).
- La factura mensual de Haulmer de noviembre (Nº 2803924) pone como neto $54.742, que es Σ comisiones **con** IVA, y agrega IVA 19 % encima (total $65.143). Contabilidad confirmó (2026-12-15) que no es IVA sobre IVA: el detalle muestra valores brutos (comisión + IVA) y el IVA desagregado es la suma del IVA de cada abono. Por eso el total del DTE debe calzar con Σ comisiones con IVA; queda por contrastar con el RCV de noviembre, cuyo total aquí figura como $65.143.
- Todas las ventas observadas son de una cuota; no hay un caso real de cuotas.

## Decisión

1. **Abono (`TerminalSettlement`)** reemplaza al lote: el depósito de TUU al banco, identificado por `(proveedor, ID de abono)`. Los abonos manuales no tienen ID de TUU. Un abono anulado libera su ID (la unicidad excluye `CANCELLED`).
2. **Pago de venta (`TerminalSalePayout`)**: una fila por conciliación de TUU (ID, cuota, fecha, monto bruto, parte de la comisión). El abono agrupa pagos, no ventas. `TerminalSale.settlement_*` queda como resumen de la primera conciliación.
3. **Agrupación automática y repetible.** Tras cada sincronización, la tarea `rebuild_terminal_settlements` llama a `terminal_settlement_service.rebuild_settlements(provider, run_id)`:
   - relee solo las ventas de esa sincronización y recalcula los abonos afectados, todos los borradores y los pagos sin abono o de abonos anulados;
   - serializa los recálculos de un proveedor bloqueando su fila, y bloquea los abonos que escribe;
   - solo escribe abonos `DRAFT` y con la guarda `status = DRAFT` en el UPDATE, así una confirmación concurrente nunca se pisa;
   - un borrador que queda sin pagos (ventas anuladas o ID cambiado) se elimina;
   - no toca pagos manuales (`external_id` vacío) ni pagos de abonos confirmados.
4. **Montos:** bruto = Σ montos de sus pagos; comisión = Σ partes de comisión (con IVA); neto = bruto − comisión, que es lo que llega al banco. La comisión de una venta se reparte entre sus cuotas según el monto y el resto del redondeo va a la última, de modo que las partes suman la comisión. Si alguna venta no tiene comisión informada, `is_complete = false` y el abono no se puede confirmar. Si alguna venta va en cuotas, `has_installments = true`: el reparto queda por verificar hasta ver un caso real.
5. **Desglose de IVA.** La API de TUU no lo entrega. Al importar, `TerminalSale.commission_net = round(comisión × 100 / (100 + tasa))` y `commission_vat = comisión − commission_net`, con la tasa de `AccountingSettings.default_vat_rate` (configurable). El abono guarda el mismo desglose sobre su total. El IVA **se reconoce con la factura mensual (el DTE manda)**: al confirmar, el asiento lleva la comisión con IVA a la cuenta puente de comisión del proveedor, sin separar IVA; la factura mensual reparte neto e IVA según el DTE y cancela la cuenta puente. El desglose del abono es informativo y sirve para cuadrar contra la factura.
6. **Medio de pago.** `TerminalSale.payment_type` es el tipo con que TUU cobra (reporte general; respaldo: sucursal). El tipo según la tarjeta queda en `card_type`. Las ventas ya importadas se recalculan desde el crudo guardado (migración 0117).
7. **Estados:** `DRAFT` (calculado, se recalcula) → `CONFIRMED` (una persona lo revisó contra la cuenta corriente; crea asiento y movimiento bancario; guarda método de depósito, asiento, movimiento, quién y cuándo) → `CANCELLED` (revierte asiento y movimiento, suelta los pagos; el recálculo puede volver a armar un borrador con el mismo ID). El modelo guarda historial.
8. **Pagos después de confirmar.** Un pago que llega o cambia con el ID de un abono confirmado no se agrega a él: queda sin abono y con `is_late = true`, como diferencia para la mesa de ajustes.
9. **Ventas anuladas** (`REVERSED`) y **efectivo** (sin ID de abono) no suman. Una venta anulada después de confirmar es una diferencia de la mesa de ajustes.
10. **Registro manual:** un abono `MANUAL` cubre ventas concretas mediante pagos sin ID de TUU; el recálculo no los mueve.
11. **Método de depósito:** el del proveedor (`default_deposit_account`), editable al confirmar.
12. **Cuadre total de ventas** (RCV, sistema y TUU): solo advierte. Distinto de `is_complete`, que sí impide confirmar porque sin comisión no hay monto.
13. **Diferencia entre TUU y el banco:** se resuelve en la conciliación bancaria y la mesa de ajustes, no editando el abono.

## Fases

1. Este ADR; modelos, desglose de IVA, clasificación por tipo de cobro, agrupación tras cada sincronización y API de solo lectura `GET /api/treasury/terminal-settlements/`.
2. Confirmación y anulación (asiento a cuenta puente, movimiento bancario, permisos por acción), registro manual, interfaz «Abonos» y vínculo en Relacionados de la venta.
3. Mesa de ajustes (pagos `is_late`, ventas anuladas tras confirmar) y conciliación bancaria sobre abonos. Las diferencias con el banco siguen en la conciliación (`DifferenceService`).
4. Factura mensual de comisiones desde abonos confirmados, con cuadre contra el DTE, y retiro de `TerminalBatch` (con su propio ADR de retiro de API).

**Fase 2, como quedó:** el movimiento de un abono vigente no se anula desde tesorería (`assert_not_owned`), solo anulando el abono. Prefijo `ABO-`. Los pagos de un abono manual llevan `external_id` vacío; si TUU informa después el mismo pago, el recálculo no lo duplica (la venta ya está cubierta). La venta muestra en Relacionados su abono (`terminal_settlement`) y el abono sus ventas, su movimiento y su asiento. La pestaña «Lotes» sigue hasta la fase 4 porque de ahí sale la factura mensual.

**Fase 3, como quedó (decisiones del usuario, 2026-12-15):**

- *Conciliación bancaria:* no hay camino propio. El ingreso de un abono confirmado lleva `transaction_number` = ID de abono de TUU y contacto = proveedor, así que la sugerencia existente lo puntúa por monto, fecha, ID y glosa. Los lotes conservan su camino hasta la fase 4.
- *Pago tardío* (`LATE_PAYOUT`): se resuelve **reabriendo** el abono (confirmado → borrador): se anula el ingreso, se revierte el asiento y el abono se recalcula en el acto con lo que informa TUU; luego se confirma de nuevo. Solo si su ingreso no está conciliado (hay que deshacer la conciliación antes).
- *Venta anulada tras abonar* (`REVERSED_SALE`): anular el cobro con tarjeta ya devolvió la venta a la CxC del terminal, y el abono también la descargó, así que la CxC queda negativa: es un saldo **a favor de TUU**, que lo descuenta de un depósito posterior. Se resuelve indicando en qué abono confirmado lo descontó: asiento Debe CxC del terminal / Haber banco y un egreso del banco por lo descontado, que se concilia junto al ingreso de ese abono. Si TUU devuelve o no la comisión de esa venta queda sin modelar hasta verlo en datos reales.
- Un abono con ajustes ya contabilizados (como afectado o como abono del descuento) no se reabre ni se anula. Un abono reabierto que queda sin pagos se anula en vez de borrarse.
- La mesa vive en la pestaña «Ajustes» de Terminal de cobro; prefijo `AJA-`.

**Fase 4, como quedó (decisiones del usuario, 2026-12-15):**

- *El DTE manda.* La factura mensual de comisiones se registra con el neto y el IVA que trae el documento del proveedor (orden de compra del producto de comisión, recibida en el acto para llevar el neto a su cuenta de gasto, y factura de compra: Debe gasto + IVA crédito / Haber proveedores). Un asiento propio cancela la cuenta puente por Σ comisiones con IVA que TUU descontó en los abonos: Debe proveedores (con el contacto del proveedor) / Haber puente. Si el total del DTE no calza con lo descontado, la diferencia queda como saldo con el proveedor y el modal la muestra antes de registrar. Así queda contabilizado el caso de noviembre (neto $54.742 = comisiones con IVA, más IVA $10.401): la puente se cancela y quedan $10.401 por pagar a Haulmer. Contabilidad aclaró que el cobro no lleva IVA sobre IVA, así que esa diferencia no es esperable: si el RCV trae un total mayor que lo descontado, hay que revisar el documento o los abonos del mes.
- *Mes por fecha de abono.* Entran los abonos confirmados y sin factura cuyo depósito cae en el mes elegido; un abono nunca se parte entre dos facturas.
- Un abono facturado no se reabre ni se anula. Anular la factura (anulación normal de facturas de compra) anula su recepción automática, revierte la cancelación de la puente y suelta los abonos para facturarlos de nuevo.
- API: `GET terminal-settlements/invoice-preview/` y `POST terminal-settlements/invoice/` (exige `billing.add_invoice`). El abono lleva `supplier_invoice` y el asiento `invoice_entry`; en Relacionados enlaza a la factura y la factura a sus abonos.
- Al implementarla apareció que `annul_invoice` y `annul_receipt` no podían revertir su propio asiento automático (`reverse_entry` sin `allow_automatic`): anular una factura de compra o una recepción con asiento fallaba siempre. Se corrigió en ambas, porque son la anulación del documento origen.
- El retiro de `TerminalBatch` va en un PR aparte, con su ADR.

## Consecuencias

- Un abono puede quedar incompleto durante días mientras TUU informa comisiones: es esperado, no un error.
- Si TUU cambia el ID de abono de un pago, el pago se mueve en el recálculo mientras el abono sea borrador; si ya está confirmado, queda como diferencia.
- `payment_type` deja de distinguir crédito y prepago en tarjetas que TUU cobra como débito; quien necesite el tipo de tarjeta usa `card_type`.
- El desglose de IVA por venta puede diferir en un peso del portal; la cifra fiscal es la del DTE.

## Alternativas consideradas

- Agrupar ventas por `TerminalSale.settlement_id`: pierde las cuotas.
- Migrar los lotes a abonos: son datos de prueba.
- Bloquear la confirmación si el cuadre total no cierra: un descuadre ajeno al depósito frenaría el ingreso al banco.
- Separar el IVA crédito al confirmar cada abono: duplica el IVA con la factura mensual o lo deja distinto del DTE.

**Ajuste de interfaz (2026-12-15):**
- El código de un abono es `ABO-<ID de abono de TUU>`; el abono manual no tiene ID de TUU y usa `ABOM-<n>` (n = id interno).
- Los pagos de venta del abono van en su propia pestaña «Pagos» del drawer. Se quitó la columna «Llegada»: un pago tardío queda sin vincular al abono y pasa a la mesa de ajustes, así que ahí nunca aparecía.
- Abonos y Ajustes son una sola vista con dos pestañas (`?vista=ajustes`); la ruta `/adjustments` redirige.
- «Facturar mes» elige el DTE del RCV (selector del cuadre fiscal) en lugar de tipear folio, fecha, neto e IVA; el backend los lee del documento y vincula el cuadre a la factura.

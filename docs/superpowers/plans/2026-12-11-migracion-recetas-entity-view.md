# Plan de migración a las recetas de entity-view

**Fecha:** 2026-12-11 · **Base:** ADR-0206 (`stack`), contrato `component-entity-view.md` §12, auditoría `audit/tablas-clientview-analisis.html`.
**Objetivo:** que las 110 entidades con tabla sigan una de las cuatro recetas (documento, maestro, línea, movimiento), con jerarquía visual y sin datos faltantes.

## Punto de partida (medido el 2026-12-11)

- 123 entidades definidas; **110 con tabla** y 60 con card. Ninguna declara kanban.
- Ya migradas a `stack`: OT, contactos y productos (tres entidades, tres features). Documentos tributarios solo ocultó «Tipo DTE».
- Por receta (heurística por nombre, ver anexo): maestro 57 · documento 28 · movimiento 16 · línea 9.
- Peso por feature: tesorería 20 tablas, inventario 19, finanzas 11, compras 9, ventas 8, contabilidad 8; el resto, 6 o menos. 22 entidades tienen más de siete columnas (tesorería 5, inventario 3).
- Contrato de datos (#647): 24 candidatos pendientes en `KNOWN`; la auditoría confirmó 2 defectos reales y encontró varios falsos positivos.

## Principios

1. **Una oleada = un PR por feature** (o por grupo de ≤8 entidades), con capturas antes y después. Nunca un PR gigante.
2. **Datos antes que diseño.** No se migra una entidad con entradas en `KNOWN` sin resolverlas: o se arregla el serializer o se documenta el falso positivo.
3. **No se borran campos originales** al crear un `f.stack`: filtros, agrupación, búsqueda y cards los siguen usando.
4. **Un kind nuevo solo con evidencia:** `identity`, `meter`, `due`, `balance` se proponen cuando haya tres entidades de dos features que los necesiten, cada uno con su ADR.
5. **Las recetas se ajustan con lo que se aprende.** Si una entidad no encaja, se anota la excepción en el contrato; no se fuerza.

## Fase 0 — Cierre de la base (1 día)

| # | Tarea | Hecho cuando |
|---|---|---|
| 0.1 | Mergear el PR de recetas (#649) | Contrato con §12 en master |
| 0.2 | Verificar cards de maestro y líneas con `stack` en el dev server | §12 sin la nota «sin verificar» |
| 0.3 | Migrar una entidad de línea (`orderLine`) y una de movimiento (`treasuryMovement`) | Las recetas 12.4 y 12.5 tienen ejemplo real |
| 0.4 | Completar el seed de demo: fecha de entrega en OT, lotes de terminal, estados variados | Las pantallas dejan de verse vacías al revisar |
| 0.5 | Resolver los 24 `KNOWN`: corregir serializers o marcar falso positivo con motivo | `KNOWN` solo con falsos positivos explicados |

## Fase 1 — Las pantallas más usadas (≈10 entidades, 1 semana)

Órdenes de venta, documentos tributarios de venta y compra, órdenes de compra, movimientos de tesorería, cuentas de tesorería, plan de cuentas, despachos y devoluciones, recepciones. Son las que se vieron en la auditoría de pantallas.

Para cada una: receta, captura antes/después, ajuste de columnas, `type-check`, `lint`, tests de la feature. Hallazgos ya identificados que se resuelven aquí:

- Estado como cinco iconos sin etiqueta en órdenes de venta y documentos (hoy ilegible).
- Notas de crédito que muestran el monto en positivo.
- Canal POS repetido en cada fila.
- Total sin saldo pendiente.
- Columna de estado «Activo» en todo el plan de cuentas.

**Entregable de la fase:** decidir con esta evidencia si hacen falta `identity`, `meter`, `due` o `balance` (hoy solo hay casos para `balance` y `meter`).

## Fase 2 — Maestros (57 entidades, 2 semanas)

Por feature, en este orden por volumen: inventario (19) → finanzas (11) → partners y RR. HH. → ajustes, créditos, perfil, resto.

- Receta 12.3: identidad con calificador, dato de decisión, estado solo si hay archivados.
- Las cards de catálogo siguen §6.3 (identidad + estado por excepción + una métrica); se verifican en pantalla.
- Entidades con más de siete columnas se reducen: se revisa cuál sobra antes de apilar.

## Fase 3 — Documentos y movimientos restantes (≈34 entidades, 1,5 semanas)

Compras, ventas, tributario y contabilidad. Receta 12.2 para documentos (folio propio, contraparte, estado, total) y 12.5 para movimientos (flujo con signo a la derecha).

## Fase 4 — Líneas de detalle (9 entidades, 3 días)

Tablas de solo lectura dentro de fichas. Receta 12.4: producto en `stack`, cantidades y subtotal alineados a la derecha. Sin card.

## Fase 5 — Vistas derivadas y kanban (decisión, no compromiso)

- Las ~61 vistas de analítica sin serializer de modelo se revisan solo si alguien las usa en una decisión. No se migran por completitud.
- **Kanban:** ninguna entidad lo declara. Si se quiere, es un proyecto aparte (diseño de la superficie, ADR y candidatos: órdenes de trabajo, órdenes de venta, documentos por cobrar). No entra en esta migración.

## Cómo se verifica cada entidad

1. Captura previa en el dev server (la rama viaja por Mutagen desde el checkout principal; refresco forzado).
2. Contrato de datos sin entradas nuevas.
3. `npm run type-check`, `npm run lint` y tests de la feature.
4. Captura posterior en tabla y en card; se guardan ambas en `audit/tablas-clientview-capturas/`.
5. Se actualiza el anexo de este plan (columna Stack).

## Riesgos

| Riesgo | Mitigación |
|---|---|
| Filas más altas (59 px frente a 45 px) reducen filas visibles | El stack solo se usa donde ahorra columnas; tablas largas numéricas quedan planas |
| Datos que no llegan (serializers) | Fase 0.5 y el test de contrato bloquean el avance |
| Revisión visual manual, lenta con el servidor de desarrollo | Agrupar entidades por pantalla y revisar en una sola pasada |
| Deriva: nuevas entidades que ignoran las recetas | Revisión de PR con la lista de §12.1; evaluar un test que avise de tablas con más de siete columnas |
| Cada PR toca el entity-view compartido | Cambios de kind solo vía ADR; las migraciones solo tocan archivos `*.entity.ts` |

## Esfuerzo estimado

Unas 5 a 6 semanas de trabajo de una persona con revisión en pantalla, sin kanban ni analítica derivada. La estimación es gruesa: se mide con la Fase 1 (si 10 entidades toman más de una semana, se replanifica el resto).

## Anexo — Entidades con tabla y receta propuesta

La receta es una heurística por nombre y puede estar equivocada; se confirma al migrar cada entidad. `Cols` es el número de columnas de la tabla hoy.

| Feature | Entidad | Receta (heurística) | Cols | Card | Stack |
|---|---|---|---|---|---|
| _shared | `orderLine` | línea | 7 | — |  |
| accounting | `account` | maestro | 7 | — |  |
| accounting | `closure` | maestro | 6 | — |  |
| accounting | `journalEntry` | movimiento | 6 | sí |  |
| accounting | `journalEntryLine` | línea | 4 | — |  |
| accounting | `ledgerMovement` | movimiento | 5 | — |  |
| accounting | `rcvApiKey` | maestro | 4 | — |  |
| accounting | `rcvDocument` | documento | 12 | sí |  |
| accounting | `rcvImport` | maestro | 12 | sí |  |
| billing | `purchaseInvoice` | documento | 6 | sí |  |
| billing | `salesInvoice` | documento | 5 | sí |  |
| contacts | `contact` | maestro | 5 | sí | ✔ |
| contacts | `contactCreditDocument` | documento | 4 | — |  |
| credits | `creditContact` | maestro | 7 | — |  |
| credits | `creditHistoryEntry` | movimiento | 5 | — |  |
| credits | `creditLedgerEntry` | movimiento | 8 | — |  |
| finance | `accountMapping` | maestro | 4 | — |  |
| finance | `budget` | maestro | 3 | sí |  |
| finance | `budgetExecution` | maestro | 4 | — |  |
| finance | `budgetVariance` | maestro | 7 | — |  |
| finance | `cashFlow` | maestro | 4 | — |  |
| finance | `financialStatement` | documento | 2 | — |  |
| finance | `importWarning` | maestro | 3 | — |  |
| finance | `reconciliationWorkbench` | maestro | 5 | — |  |
| finance | `simulationMatch` | maestro | 3 | — |  |
| finance | `statement` | documento | 8 | sí |  |
| finance | `statementLine` | línea | 8 | — |  |
| hr | `absence` | maestro | 5 | sí |  |
| hr | `employee` | maestro | 8 | sí |  |
| hr | `employeeMovement` | movimiento | 7 | sí |  |
| hr | `loanInstallment` | movimiento | 6 | — |  |
| hr | `payroll` | documento | 12 | sí |  |
| hr | `payrollItem` | documento | 4 | — |  |
| inventory | `attribute` | maestro | 3 | sí |  |
| inventory | `category` | maestro | 5 | sí |  |
| inventory | `costs` | maestro | 3 | — |  |
| inventory | `inventoryCount` | maestro | 6 | sí |  |
| inventory | `inventoryDocument` | documento | 5 | sí |  |
| inventory | `inventoryDocumentDetail` | documento | 4 | — |  |
| inventory | `procurement` | maestro | 9 | — |  |
| inventory | `product` | maestro | 5 | sí | ✔ |
| inventory | `productVariant` | maestro | 6 | — |  |
| inventory | `productionAnalysis` | maestro | 5 | — |  |
| inventory | `salesImpact` | maestro | 8 | — |  |
| inventory | `salesShare` | maestro | 4 | — |  |
| inventory | `stockAnalysis` | maestro | 4 | — |  |
| inventory | `stockMove` | maestro | 5 | sí |  |
| inventory | `stockReport` | maestro | 5 | sí |  |
| inventory | `subscriptionAnalysis` | maestro | 9 | — |  |
| inventory | `uom` | maestro | 6 | sí |  |
| inventory | `uomCategory` | maestro | 3 | sí |  |
| inventory | `warehouse` | maestro | 4 | sí |  |
| orders | `paymentHistory` | movimiento | 4 | — |  |
| partners | `partner` | maestro | 9 | sí |  |
| partners | `partnerEntry` | movimiento | 3 | — |  |
| partners | `partnerLedger` | movimiento | 4 | — |  |
| partners | `partnerMovement` | movimiento | 4 | — |  |
| partners | `profitDistribution` | maestro | 9 | — |  |
| partners | `projectionRow` | maestro | 4 | — |  |
| pos | `draftCart` | maestro | 4 | — |  |
| production | `bom` | maestro | 5 | sí |  |
| production | `outsourcedPurchase` | maestro | 5 | — |  |
| production | `workOrder` | documento | 7 | sí | ✔ |
| production | `workOrderMaterial` | documento | 5 | — |  |
| profile | `partnerTransaction` | movimiento | 5 | — |  |
| profile | `payroll` | documento | 6 | — |  |
| profile | `unifiedPayment` | movimiento | 4 | — |  |
| purchasing | `purchaseFulfillment` | maestro | 8 | sí |  |
| purchasing | `purchaseNote` | documento | 6 | sí |  |
| purchasing | `purchaseReceipt` | documento | 7 | sí |  |
| purchasing | `purchaseReceiptLine` | línea | 3 | — |  |
| purchasing | `purchaseReturn` | documento | 7 | sí |  |
| purchasing | `purchaseReturnLine` | línea | 3 | — |  |
| purchasing | `subscription` | maestro | 6 | sí |  |
| purchasing | `subscriptionNote` | documento | 5 | — |  |
| purchasing | `subscriptionOrder` | documento | 4 | — |  |
| sales | `posSession` | documento | 7 | sí |  |
| sales | `posTerminal` | maestro | 6 | sí |  |
| sales | `saleDelivery` | documento | 7 | sí |  |
| sales | `saleDeliveryLine` | línea | 3 | — |  |
| sales | `saleFulfillment` | maestro | 8 | sí |  |
| sales | `saleNote` | documento | 6 | sí |  |
| sales | `saleReturn` | documento | 7 | sí |  |
| sales | `saleReturnLine` | línea | 2 | — |  |
| settings | `auditLog` | movimiento | 6 | — |  |
| settings | `group` | maestro | 2 | sí |  |
| settings | `payrollConcept` | documento | 4 | sí |  |
| settings | `user` | maestro | 7 | sí |  |
| tax | `fiscalMatch` | maestro | 6 | sí |  |
| tax | `taxPeriod` | maestro | 4 | sí |  |
| treasury | `bank` | maestro | 3 | sí |  |
| treasury | `bankLoan` | maestro | 9 | sí |  |
| treasury | `cardChargeLine` | línea | 4 | — |  |
| treasury | `check` | documento | 6 | sí |  |
| treasury | `creditCardStatement` | documento | 7 | sí |  |
| treasury | `creditLine` | línea | 7 | sí |  |
| treasury | `loanInstallment` | movimiento | 8 | — |  |
| treasury | `loanScheduleRow` | maestro | 7 | — |  |
| treasury | `paymentMethod` | movimiento | 5 | sí |  |
| treasury | `posSessionDetail` | documento | 8 | — |  |
| treasury | `statementCharge` | documento | 5 | — |  |
| treasury | `terminalBatch` | documento | 6 | sí |  |
| treasury | `terminalDevice` | maestro | 4 | sí |  |
| treasury | `terminalProvider` | maestro | 4 | sí |  |
| treasury | `terminalProviderApiKey` | maestro | 4 | — |  |
| treasury | `terminalSale` | maestro | 11 | sí |  |
| treasury | `terminalSyncRun` | maestro | 10 | sí |  |
| treasury | `treasuryAccount` | maestro | 6 | sí |  |
| treasury | `treasuryMovement` | movimiento | 6 | sí |  |
| treasury | `unbilledCharge` | maestro | 5 | sí |  |
---
layer: 00-context
doc: domain-glossary
status: active
owner: core-team
last_review: 2026-04-21
---

# Domain Glossary

Definitive vocabulary. When a term appears in code or docs, use this meaning — do not redefine.

## Orders family

| Term | Definition | Backend entity |
|------|------------|----------------|
| **SaleOrder** | Commitment to deliver goods/services to customer | `sales.SaleOrder` |
| **PurchaseOrder** | Commitment to acquire goods/services from supplier | `purchasing.PurchaseOrder` |
| **WorkOrder** | Production job on shop floor, linked to SaleOrder | `production.WorkOrder` |
| **Order hub** | Frontend aggregate view over the 3 above — NOT a backend entity | `features/orders` only |

## Products (UI terms — Spanish, canonical; ADR-0215)

| UI term | Definition | Backend entity |
|---------|------------|----------------|
| **Bien** | Physical good. With stock control it moves inventory; without it (insumos, artículos de oficina) it is bought and expensed. Replaces «Almacenable» and «Consumible» | `Product.Type.STORABLE` (+ `track_inventory`) |
| **Fabricable** | Good made in-house from a BOM | `Product.Type.MANUFACTURABLE` |
| **Servicio** | Non-physical product, sold or bought; never holds stock | `Product.Type.SERVICE` |
| **Contrato (suscripción)** | Recurring agreement with a supplier for a service: generates one purchase order per period. Recurrence lives here, not on the product | `inventory.Subscription` |

## Financial

| Term | Definition |
|------|------------|
| **Folio** | Fiscal sequential number on invoices/receipts. Validated for gaps |
| **Period** | Fiscal period (month/year). Closed periods reject new entries |
| **Reconciliation** | Match bank statement lines with internal transactions |
| **Journal entry** | Double-entry accounting record (debit = credit) |

## Payments & POS (UI terms — Spanish, canonical)

| UI term | Definition | Backend entity |
|---------|------------|----------------|
| **Terminal de cobro** | Card-payment device (e.g. TUU) linked to a provider; captures card sales | `treasury.PaymentTerminalDevice` |
| **Proveedor de terminal de cobro** | Company operating the terminals; owns the bridge/settlement account and commissions | `treasury.PaymentTerminalProvider` |
| **Lote de terminal de cobro** | Daily settlement batch typed by hand; being replaced by *abono* (ADR-0224) | `treasury.TerminalBatch` |
| **Abono de terminal de cobro** | The provider's deposit to the bank, grouped by the provider's settlement ID from imported sales; confirmed by a person (ADR-0224) | `treasury.TerminalSettlement` |
| **Ajuste de abono** | An incident on a confirmed terminal settlement: a payout TUU reported afterwards (resolved by reopening the settlement) or a sale reversed after being deposited (resolved by recording where TUU deducted it) (ADR-0224) | `treasury.TerminalSettlementAdjustment` |
| **Pago de venta de terminal** | One provider reconciliation of a sale (settlement ID, installment, gross amount, commission share) | `treasury.TerminalSalePayout` |
| **Venta de terminal de cobro** | One sale captured by a TUU terminal, synced read-only from the TUU report APIs (cash or card, DTE type, commission, settlement) | `treasury.TerminalSale` |
| **Sincronización TUU** | One execution that downloads the TUU reports for a provider and date range, storing raw responses and upserting sales | `treasury.TerminalSyncRun` (+ `TerminalSyncPayload`, settings `TerminalSyncSettings`) |
| **Tarjeta (terminal de cobro)** | Payment method type for card sales through a terminal de cobro | `PaymentMethod.Type.CARD_TERMINAL` |
| **Caja POS** | Point-of-sale register (cash drawer + allowed payment methods). NOT a terminal de cobro | `treasury.POSTerminal` |
| **Sesión de POS** | Open/close period of a Caja POS (apertura, cierre, arqueo). Use "sesión de POS" in wizards, toasts and errors — never bare "Cerrar sesión" (reads as logout) nor "sesión de caja". Only the opener or a superuser can close it | `treasury.POSSession` |

Inside the "Terminal de cobro" section, sub-tab labels may be shortened ("Proveedores", "Terminales", "Lotes") because the section header gives the context.

## Cuadre (control fiscal)

| Term | Definition |
|------|------------|
| **Cuadre** | Control de que el ERP, TUU y el SII (RCV) digan lo mismo. Nombre único en la UI; en código `fiscal_match`. «Conciliación» queda reservado a la conciliación bancaria (ADR-0141). |
| **Grupo de cuadre** | `tax.FiscalMatch`: un documento ERP (0..1) con sus ventas TUU (0..N) y registros RCV (0..N), o un registro externo huérfano esperando su documento. Lo resuelve `run_fiscal_match` cada 10 min. |
| **Estado de parte** (`PartState`) | De cada parte (ERP, TUU, RCV): `MATCHED` Cuadrado, `PENDING` Pendiente, `MISSING` Falta, `DIFF` Advertencia, `AMBIGUOUS` Ambiguo, `NOT_APPLICABLE` No aplica, `SUMMARY_ONLY` Solo resumen. |
| **Estado de grupo** (`FiscalMatchStatus`) | Derivado de las partes, por prioridad: `EXCLUDED`, `AMBIGUOUS`, `DIFF` (Con advertencias), `MISSING_ERP` (Falta en el ERP), `MISSING_EXTERNAL` (Falta en SII/TUU), `PENDING`, `MATCHED`. |
| **Puntaje de coincidencia** | Número 0–100 que ordena los candidatos de una columna de la ficha de cuadre: monto 40, día 25, RUT 20, tipo 15; el mismo folio compatible vale 100. Solo ordena, nunca bloquea (ADR-0141 D13). |
| **Advertencia bloqueante** | Aviso de un candidato que corresponde a una regla que el guardado rechaza (tipo distinto, otra dirección, venta anulada, segundo registro del SII, sin pago libre compatible). Las demás («Otro monto», «Otro día», «Otro RUT») no bloquean: el usuario decide. |
| **Con advertencias / Advertencia** | Etiqueta del estado `DIFF`: «Con advertencias» en el grupo y «Advertencia» en una parte (reemplaza a «Con diferencia»). Lo dejan así, una vez guardado: un pago TUU de otro monto que el de la venta, un RCV de otro monto y, en facturas y notas, un RCV de otro RUT. «Otro día» solo avisa en la tarjeta: no cambia el estado. |
| **Cambios en espera** | Uniones y quitas de la ficha de cuadre aún no guardadas; «Guardar» las envía juntas, todo o nada (`apply/`). |

## Production

| Term | Definition |
|------|------------|
| **Route** | Sequence of operations to produce an item |
| **Operation** | Single step on route (e.g. "cut", "print", "bind") |
| **Machine** | Physical resource executing operations |

## Workflow

| Term | Definition |
|------|------------|
| **State machine** | Defined in `workflow` app, governs entity transitions |
| **Transition** | Named edge between states, may require permissions |
| **Approval** | Transition gated by user role check |

## Frontend-specific

| Term | Definition |
|------|------------|
| **Feature** | Self-contained module under `features/[name]/` |
| **Barrel** | `features/[name]/index.ts` — only public entry point |
| **Contract** | Signed API (component props, hook return, endpoint schema) |
| **Shared component** | Promoted to `/components/shared/`, reused ≥3 modules |

## Ambiguity flags

Terms NOT to use (use canonical left column instead):

| Avoid | Use |
|-------|-----|
| "Invoice order" | SaleOrder or Invoice (distinct) |
| "Job" | WorkOrder (if shop floor) or Celery task (if async code) |
| "Status" (bare) | Entity-specific state, see [state-map](../20-contracts/state-map.md) |
| "Client" | Customer (business) or frontend (code) — disambiguate |
| "Dispositivo (de pago / integrado)", "hardware", "maquinita", "datáfono", "terminal de pago" | Terminal de cobro |
| "Proveedor de pago", "proveedor de terminal" | Proveedor de terminal de cobro |
| "Lote de pago", "lote terminal" | Lote de terminal de cobro |
| "Terminal" (bare, for a POS register) | Caja POS |
| "Cuadre fiscal", "estado de cuadre", "reconciliación" (fiscal) | Cuadre |

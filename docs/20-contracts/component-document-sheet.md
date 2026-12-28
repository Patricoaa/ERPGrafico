# Contract: Document Sheet (ficha documental)

> Layer 20 · ADR-0083 (replaces the Order Hub) · builds on ADR-0080 (`DocumentRef`, relations) and `component-entity-drawers.md`.
> Code: `components/shared/DocumentDrawerShell.tsx`, `DocumentLifecycle.tsx`, `DocumentActionsMenu.tsx`, `DocumentFieldGrid.tsx`, `RelatedDocumentsTable.tsx`; `features/documents` (`DocumentRelationsTab`, `resolveRegistryActions`); reference implementation `features/orders/components/sheet/OrderSheet.tsx`.

## 1. When

Every **document** (OV, OC, invoice/note, delivery, receipt, payment, stock move, journal entry, work order, returns…) opens in a document sheet, from any entry point (`openEntity`, list `?selected`, relations, search). Master data (contacts, products, users) keep their own master drawers.

## 2. Anatomy

```
Drawer (left, formDrawerWidth("master"))      — or embedded body (POS)
├─ Header       identity (useDrawerIdentity) · "Volver a…" (openEntity stack)
│               · ⋮ DocumentActionsMenu (circular ghost button next to close; includes Imprimir)
├─ Lifecycle    DocumentLifecycle — steps only, no figures (OV/OC, invoices)
├─ TabBar       horizontal, variant "underline"
│   ├─ Resumen     Contexto (DocumentFieldGrid) + Productos (table + totals box)
│   ├─ Relaciones  DocumentRelationsTab
│   └─ (type-specific, only if Relaciones does not cover it)
└─ Sidebar      EntitySidebar (frame rail, ADR-0170), hidden when embedded
```

Reference implementations: `OrderSheet` (OV/OC, owner-approved pilot 2026-10-15), `InvoiceSheet` (invoices/notes, U3) and the generic **`DocumentSheet`** (`@/features/documents`, U5) used by every other document: deliveries, receipts, purchase returns, inventory documents, stock moves, treasury movements, checks, terminal batches, profit distributions, payrolls (`PayrollDetailDrawer`: no lifecycle; Resumen opens with a `MetricStrip` (employee + role, period, worked days, base salary) instead of the context row, then one editable table of haberes and descuentos and one of advances/loans (`EditableCollection` with `addAction`, pickers styled like the POS variant selector), and the final totals box, recomputed live from the tables with the backend rule (net = Σ haberes − Σ descuentos); the draft footer holds Eliminar borrador · Propuesta inicial · Guardar cambios · Contabilizar; payments of a posted payroll are in the ⋮ menu and in Relaciones; once posted the advances table becomes «Anticipos, préstamos y pagos», adding salary payments with the effective date and status of each movement). Employee-movement statuses use one source, `features/hr/employeeMovementStatus.ts` (same labels as the backend: Borrador · Contabilizado · Saldado · Anulado). `DocumentSheet` also accepts `footer` (fixed action bar, rendered in embedded mode too) and per-section `actions`; a section without `title` renders no header. `statusLabel` passes the model label of `status` to the header badge. New documents must use `DocumentSheet` (pass `context`, `sections`, `status`, actions) instead of composing the shell by hand. Documents whose UI is a workflow of its own (work order) keep it and expose relations with `DocumentRelationsButton`.

| Rule | Detail |
|---|---|
| Tabs | Horizontal `underline` (precedent: `ContactDrawer`). ≤5 visible; hide empty ones with `hidden`. |
| Header | Always **title + subtitle**, so every sheet has the same two-line header. Title = document number (`display_id`); subtitle = what qualifies it (registry `subtitleTemplate`/`description` + `subtitleSuffixTemplate`), falling back to the **entity type name** (e.g. "Orden de Venta"). Never filler such as "Detalle del…". |
| Tab rule | The underline `TabBar` draws its bottom rule as the container's own `border-b` (in flow, `shrink-0`), so it renders in every entity; the active bar overlaps it. Do not re-add it as an absolutely positioned element. |
| Embedded tables | `Collection` drops the bottom rule of the last row of the last `tbody` (the container already has a border; the `tfoot` keeps its own `border-t`). Do not compensate per sheet. |
| Source document | Shown and navigated through **Relaciones**. Forms (e.g. `JournalEntryEditDrawer`) have no manual source-document selector; the `source_*` link is system-managed (automatic documents) and PATCH leaves it untouched. |
| Resumen | **Contexto** (no section header, **one row** of up to 4 fields): partner (link to its sheet), date **with time**, the field that qualifies the document (channel or warehouse; POS session when present) and **notes** (clamped to 2 lines). No document number (it is the title), no repeated statuses (the lifecycle shows them). All values **left-aligned** (`DataCell` cells center by default: pass `w-auto justify-start text-left`). **Productos** (documents with lines): table from `<Entity>LineFields.toColumns()` (invariant 13) — product and linked documents (OT…) open their sheet stacked on the document; column order: product · quantity · unit price · fulfilled · invoiced · linked documents · **subtotal last** — set `placement: 'detail'` on every field, otherwise `toColumns()` reorders by semantic zone (amounts go to the header zone); prices/subtotals **net**: gross-first documents (OV) store gross lines, so the serializer exposes `unit_price_net`/`subtotal_net` (allocation of `total_net`, `allocate_line_nets`, exact sum); fulfilled/invoiced as plain quantities (no %). Sales lines with a discount add a **Dto. (IVA incl.)** column after quantity (percentage · gross amount), only when some line has one (ADR-0261). Under it, a right-aligned totals box: Descuento global (IVA incl., only when present; the subtotal already includes it), Subtotal (Σ line subtotals), IVA, Total, Pagado, Saldo pendiente. No separate "Líneas" tab. |
| Status | Only `StatusBadge` (invariant 7) — including lifecycle steps (`variant="hub"`). |
| Money/quantities | `formatCurrency`/`DataCell.Currency`/`QuantityDisplay`, `tabular-nums`. No `toLocaleString`. |
| Cards | No cards inside the sheet; groups are `Section`/`Section.Header` + borders. |

> **ADR-0170:** `DocumentDrawerShell` pasará a apoyarse en el marco `EntityDrawer` (fase 7) tomando solo su cabecera, ⋮, riel y estados de carga/error; los documentos **no** usan el modo según política ni el aviso de bloqueo, y no cambian por fuera. Ver [component-entity-drawer.md](./component-entity-drawer.md).

## 3. Lifecycle — `DocumentLifecycle`

`steps: { id, label, icon, status: success|active|neutral|destructive|not_applicable, progress?, detail? }[]`, `onStepClick?`, `activeStepId?`. No figures: amounts live in the Resumen totals box.

- Step ids equal relation areas (`origin`, `billing`, `production`, `logistics`, `treasury`); clicking a step opens Relaciones filtered by that area.
- Computed from the document's own normalized fields (`invoicing_status`, delivery/receipt status, `pending_amount`, OT progress) — never from relation buckets (retired in U6; orders expose typed `invoices`/`notes`/`deliveries`/`receipts`). OV/OC: `getOrderLifecycle`.

## 4. Actions — `DocumentActionsMenu` + registries

One **actions button in the Drawer header, next to close** (`headerActions`), with the same language as the close button (circular ghost icon `⋮`, tooltip "Acciones · {next step}", dot (`bg-primary`) when a next step is pending) and the `DataCell.ActionMenu` item style. Menu order: "Siguiente paso" (primary), the other actions, the output group, then destructive ones separated. The output group is **Imprimir · Descargar PDF** when the sheet passes `output` (wired from `useDocumentOutput`, which shows «Generando PDF…» while it loads; ADR-0169, ADR-0258); a `DocumentSheet` gets it with `printable`. There is no browser printing from a sheet: `onPrint`, `PrintableLayout` and `usePrintableDrawer` were removed (ADR-0169 phase 4). Disabled actions stay visible with their reason underneath.

- Source: the per-type action registry (`features/<app>/actions.tsx`, `ActionRegistry<T>`). Evaluate with `resolveRegistryActions(registry, doc, permissions, exclude)` — permission (any of `requiredPermissions`), `excludedStatus`/`requiredStatus`, `checkAvailability`, `isDisabled` + `disabledTooltip`.
- **Primary** ("Siguiente paso") = first enabled action of the cycle priority (OV/OC: `complete-folio` → `create-work-order` → `register-delivery`/`register-reception` → `confirm-service-delivery` → `invoice-by-lines` → `register-payment`). No primary when the cycle is complete.
- "Ver …" actions of the Hub (`view-*`, `payment-history`) are not offered: Relaciones replaces them.
- Destructive actions (`destructive: true`: cancel/annul the document) always go last, separated.
- Execution runs inside the sheet (`useOrderActionEngine` for commercial documents). **No global engine, no `ref`.** After success: refetch the document and `useInvalidateDocuments()`.
- Actions must **not** close the sheet: the `ENTITY_DRAWERS` adapter does not wire `onSuccess` (it empties the `openEntity` stack).

## 5. Relations tab — `DocumentRelationsTab`

Props: `label`, `id`, `sectionActions?: Partial<Record<DocumentDomain, DocumentActionItem[]>>`, `rowActions?: (link) => DocumentActionItem[]`, `domain?`, `onDomainChange?`, `window?: "recent" | "all"` (default `recent`, ADR-0155).

- Groups `GET /api/core/documents/{label}/{id}/relations/` by `target.domain` (backend-declared, `document-relations.md`) in cycle order; each group: `SectionHeader` (count + sum of non-cancelled `amount`) + its actions.
- Recent window (ADR-0155): the tab asks `window=recent`; an area with hidden links shows "N anteriores" and the tab offers **Ver más (N)**, which re-requests with `window=all` for the whole tab. Applies to every entity that uses the tab.
- An area with actions is shown even when empty, with the action as empty state ("Sin documentos de tesorería · Registrar pago").
- Areas: Origen, Facturación, Manufactura, Logística, Tesorería, Contabilidad, **RRHH** (ADR-0155), **Contactos**, Otros. The backend adds indirect links for the sheet: **journal entries of the related documents** (Contabilidad) and the **counterparties** (customer/supplier/contact) of the document and its related documents (Contactos, each once).
- Rows: `RelatedDocumentRow` — **one line, the whole row is the link** to the entity's sheet (`openEntity`, stacked with "volver"; no sheet → canonical URL): entity icon (`getEntityIcon`, `ENTITY_REGISTRY`) · `display_id` · type/role · `DocumentRef.detail` **only for Contactos and Tesorería** (truncated; partner only when it differs from the sheet's own) · amount (relation amount, e.g. allocated, else `DocumentRef.amount`) · `StatusBadge` with the model label (`DocumentRef.status_display`), never the global map wording. Only what identifies the document; everything else is one click away in its sheet (full text in the row tooltip). Row actions "⋯" sit outside the link. `accessible=false` shows the row without link ("· sin acceso").
- Group total = Σ non-cancelled amounts (not shown for Contactos).
- States: shaped skeleton; inline error (does not break the sheet); global empty state; count of `unresolved` references.

## 5b. Navigation

> **ADR-0152:** each document opens in **its own tab** (several per list; equal titles get ` (2)`); the only deep link is `?open=label:id` (ADR-0168), read by `GlobalModalProvider`. The "Volver a …" wording below predates the tab model.

The list row opens the sheet **through the `openEntity` stack** (not a page-local drawer), so everything opened from it (product, OT, related documents) shows "Volver a {display}". Closing the stack clears `?selected`. Sheets call `setEntityDisplay(label, id, display_id)` once loaded so the back label shows the real number. Entity drawers that need full data (e.g. product) accept an `id`-only open via a loader (`ProductByIdDrawer`).

### Lists

Document lists open the sheet with `openEntity(label, id, row)` (the row feeds the tab title) and highlight the row of the active tab with `useActiveEntityId(label)` (`@/components/providers`, ADR-0168). The deep link is `?open=label:id`, read by the provider. Lists embedded in a host with their own panel (POS) pass `null`.

## 6. Embedded mode

`DocumentDrawerShell embedded` renders a compact header + body without `Drawer` and without the activity sidebar. Used by the POS (`OrderSheet embedded posSessionId`). The embedded sheet owns its action engine.

**POS (ADR-0121):** the sales drawer is the only drawer of the POS. Rows open their document embedded in that same drawer (`embedded`), replacing the list, with «Volver a la lista» (`onBack`). The embedded sheet does not draw its own header: title, subtitle and actions are portaled into the container header through `DocumentHeaderSlotContext`. Opening another document replaces it. At most one nested drawer (product, contact, work order) may sit above it, replacing any previous one; the sales drawer wraps its subtree in `EntityNavigationScope` and `DrawerScope { boundary: "screen", className: "pos-motion" }` (`components/shared/Drawer.tsx`). Motion is ease-in (`--ease-pos-enter`, globals.css).

## 6b. POS session sheet (`treasury.possession`)

`POSSessionSheet` (`features/treasury`) is the only surface of a POS session: sessions list (`?selected`), the Caja POS **Relaciones** tab and any `openEntity("treasury.possession", id)`. It composes `DocumentDrawerShell` (not `DocumentSheet`) because its Resumen is an executive view. Idea: the Resumen explains the session in seconds; the other tabs explain the detail without duplicating each other.

| Tab | Answers | Content |
|---|---|---|
| Resumen | What happened; does anything need attention | Alerts first (cash difference, pending terminal payments) with a button to the tab that investigates them · indicators (ventas netas, órdenes de venta + devoluciones, ticket medio bruto with its criterion, duración + time zone) · operational info (responsable, cerrada por, apertura/cierre, fondo, punto de venta) · **net** collections by method with % (after refunds) |
| Ventas | What was sold/returned/collected | Commercial balance (gross, returns, net, counts kept separate, tax note) · one table of sales (+) and returns (−) with document link (`openEntity`), date-time, customer (walk-in flagged), method, amount, status |
| Tesorería | How much cash there should be | Esperado / contado / diferencia · transparent formula (fondo + ventas efectivo − devoluciones + entradas − retiradas) · **every** treasury movement associated with the session (sale collections included, each opening its movement sheet) · movements outside the session |
| Cierre (closed only) | How it ended; do declared amounts match | Who/when, result («Coincide» ≠ «revisado»), cash count (expected, declared, difference with its declared reason, the adjustment movement it generated, cash withdrawn at close and what stays in the box), non-cash collections, closing notes with author and time; the cash difference is shown once (not repeated in Incidencias) |
| Actividad | Who did what, when | Read-only chronological history, newest first, time zone visible, filters by event type and responsible; each event may link to its document |
| Relaciones | Linked documents | The Caja POS (`pos_box`) and the session's sales (`pos_sale`) |

Backend: `GET treasury/pos-sessions/{id}/overview/` (alerts, sales balance + rows, net collections, closing) and `/activity/` (`treasury/pos_session_overview.py`, fixed query count — zero N+1) next to the existing `/summary/` (cash ledger). Activity merges session open/close, operator passes, draft-step tracking (`SaleTrackingEvent`, including POS partner withdrawals via `Step.PARTNER_WITHDRAWAL`), treasury movements without a sale (incl. cash partner withdrawals), returns and work orders. Activity has one row per sale (who, customer, amount, method; partial payments show «cobrado/pendiente»), one «Faltante/Sobrante de caja» row for the close difference (linked to its adjustment movement, which is not repeated as a movement) and an `amount` column. Ventas rows carry `collected`/`pending` (pending = total − returned − collected) and a «Por cobrar» KPI. Descriptions are always Spanish; `reference` is a clickable link to the related document. KPI sections (first block of Resumen, Ventas, Tesorería, Cierre) use `StatCard` with no section divider. The actions menu downloads the X (open) / Z (closed) PDF.

Not captured by the system yet (so not shown): counts by denomination, declared amounts for card/transfer, supervisor review status and POS connection state at close.

**Payment methods are never hardcoded:** Cobros por métodos lists the methods enabled today for the Caja POS (`allowed_payment_methods`, active, for sales) with their configured names, plus any method that collected in the session and is no longer enabled (marked «ya no habilitado»); legacy movements without a method group by type.

**Configuration lock (`treasury/pos_lock.py`):** while a session is OPEN, the Caja POS, its allowed payment methods, the treasury accounts it uses (default, allowed, method account/settlement, session account) and the accounting accounts linked to those (plus the `pos_*` accounts of `AccountingSettings`) cannot be edited or archived through the API (`DOCUMENT_LOCKED`, 422). Serializers expose `pos_session_locked` (precomputed with `annotate_pos_lock`, no N+1); `PosTerminalDrawer` shows a notice and disables the form. Closing the session releases the lock.

Caja POS ↔ sesiones: backend labels `treasury.posterminal` (provider `pos_terminal_relations`: every session of the box, newest first, role `pos_session`) and `treasury.possession` (links back with role `pos_box`). The box drawer (`PosTerminalDrawer`) has tabs **Configuración** / **Relaciones**.

## 6c. Partner sheet (`contacts.partner`)

`PartnerDrawer` (`features/partners`) follows the POS session pattern (ADR-0133): Resumen explains the partner in seconds, other tabs answer different questions.

| Tab | Answers | Content | Secondary actions |
|---|---|---|---|
| Resumen | How is the partner; what needs attention | Alerts first, each a single button that goes to Capital · «Datos del socio»: rows (linked contact, partner since, RUT) with the capital distribution donut (partner highlighted, no legend) as a second column inside the same section · annual participation evolution line chart (`partnerStake`) | none |
| Capital | How is the equity made up | Equity composition as `Section.Row`s (subscribed, paid-in, pending, excess, retained earnings, dividends payable, provisional withdrawals, net) with each line's ghost action in a final column; no chart | Suscribir / reducir · Registrar aporte (prefilled with pending) · Formalizar exceso · Distribuir utilidades retenidas · Pagar dividendos · Registrar retiro · Transferir capital (on the «Patrimonio neto» row, origin prefilled) |
| Movimientos de capital | What happened | All movements from the ledger (type filter, search, pagination) | Ver documento |
| Utilidades | Which profit-distribution resolutions the partner takes part in | `distributionPartner` entity-view (shared with the distribution wizard step 3 and the distribution drawer): the partner's row per resolution — participation evolution (only with reinvestment), gross, offset, net, dividends, reinvestment, retained, paid | Ver distribución |
| Relaciones | What it links to | `DocumentRelationsTab` with label `contacts.partner`: contact, journal entries of its movements, distributions it takes part in | none |

**Actions.** `buildPartnerActions` (`features/partners/components/partnerActions.tsx`) is the single source. `placement` (`"capital" | "results" | "menu"`) only groups the header «⋯» menu, which lists every visible action via `partnerMenuActions`; `line` ties an action to a composition line (`partnerLineAction`). Visibility rules: `partner_excess_capital > 0`, `partner_dividends_payable_balance > 0`, `partner_earnings_balance > 0`; contribution, subscription, withdrawal and transfer always. «Dar de baja» is in the menu, disabled with `disabledReason` when `demoteBlockedReason` is set. All tables in the sheet use client pagination and `UnifiedSearchBar` through `usePartnerTableSearch` (URL params prefixed per table).

**Backend.** `GET /contacts/{id}/partner_overview/` (`contacts/partner_overview.py`, fixed query count, N+1 test): alerts (`code`, `severity`, `amount`, `target_tab`, `action`), KPIs, partner data, composition. **Alerts are owned by the backend**; the frontend maps `action` to `run(...)` and never recomputes thresholds (a parity test compares them with the row-level `visible` rules). 400 if the contact is not a partner (404 if it does not exist); read permission like `partner_statement`.

**Relaciones.** Provider in `contacts/relations.py` for `contacts.partner` (a view label over `Contact` restricted to partners: `DocumentType.queryset` / `permission`, see `document-relations.md` §3). Journal entries and resolutions are preloaded (`select_related`) because showing a journal entry costs 2 extra queries in core otherwise.

## 7. Anti-patterns

- Opening a document in a surface other than its sheet (Hub, ad-hoc modal).
- Reintroducing relation buckets (`related_documents`-style dicts) instead of the relations endpoint or typed summary fields.
- Global action engines / imperative refs to run document actions.
- Hand-built label/value grids (`<span className="text-xs text-muted-foreground">` + `<p>`) instead of `DocumentFieldGrid`.
- Inline table columns for lines instead of `*Fields.toColumns()`.

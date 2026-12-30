---
layer: 10-architecture
doc: adr-index
status: active
owner: core-team
last_review: 2026-05-28
---

# Architecture Decision Records

## When an ADR is required

- New core dependency (runtime, framework, major lib).
- Mass refactor affecting ≥3 features / ≥3 apps.
- Change to any contract in `/docs/20-contracts/`.
- Change to a global invariant (`90-governance/GOVERNANCE.md`, copied into `AGENTS.md`).
- New cross-cutting pattern (auth, caching, error handling).

No PR may merge if it contradicts an `Accepted` ADR without first superseding it.

## Format

Filename: `NNNN-kebab-title.md` — NNNN is zero-padded sequence.

```markdown
---
id: NNNN
title: …
status: Proposed | Accepted | Superseded by NNNN | Deprecated
date: YYYY-MM-DD
author: …
---

# NNNN — Title

## Context
What forces motivate this decision. What constraints exist.

## Decision
The chosen approach, stated as an instruction.

## Consequences
Positive, negative, neutral. What becomes easier, what becomes harder.

## Alternatives considered
Briefly — what else, why rejected.

## References
Links to playbooks, contracts, external docs.
```

## Lifecycle

```
Proposed → (review) → Accepted → (later) → Superseded | Deprecated
```

- `Proposed`: open PR, under review.
- `Accepted`: merged, enforceable.
- `Superseded by NNNN`: replaced; link forward, keep file for history.
- `Deprecated`: no longer applies; link to replacement context.

## Index

| ID | Title | Status |
|----|-------|--------|
| [0001](0001-nextjs-app-router.md) | Next.js App Router | Accepted |
| [0002](0002-typescript-strict-zero-any.md) | TypeScript strict + zero-any | Accepted |
| [0003](0003-tailwind-v4-theme-inline.md) | Tailwind v4 `@theme` inline | Accepted |
| [0004](0004-shadcn-ui-base-components.md) | Shadcn UI base components | Accepted |
| [0005](0005-tanstack-query-for-server-state.md) | TanStack Query for server state | Accepted |
| [0006](0006-zod-react-hook-form-for-all-forms.md) | Zod + react-hook-form for all forms | Accepted |
| [0007](0007-feature-sliced-design-frontend-structure.md) | Feature-Sliced Design frontend structure | Accepted |
| [0008](0008-drf-viewsets-service-layer.md) | DRF ViewSets + service layer | Accepted |
| [0009](0009-celery-for-async-side-effects.md) | Celery for async side effects | Accepted |
| [0010](0010-jwt-auth-via-api-token.md) | JWT auth via `/api/token/` | Accepted |
| [0011](0011-centralized-autosave-for-settings-panels.md) | Centralized autosave for settings panels | Accepted |
| [0012](0012-unified-system-versioning.md) | Unified system versioning | Accepted |
| [0013](0013-action-dock-pattern.md) | ActionDock pattern for floating tasks | Accepted |
| [0014](0014-decimal-places-transactional-totals.md) | `decimal_places=0` for transactional document totals | Accepted |
| [0015](0015-document-service-and-metadata-schema.md) | DocumentService and Metadata Schema for UI Forms | Superseded by 0020 / 0025 §2.2 |
| [0016](0016-post-refactor-architecture-f5.md) | Post-refactor architecture — F5 GenericForeignKey + ProductTypeStrategy | Accepted |
| [0017](0017-feature-flags-decision.md) | Omit feature flags in architectural refactor (big-bang) | Accepted |
| [0018](0018-postgresql-tsvector-migration.md) | PostgreSQL `tsvector` migration for UniversalSearch | Accepted |
| [0019](0019-entity-detail-route-convention.md) | Searchable Entity Detail Route convention | Superseded by 0020 (detail mechanism; D-02/D-03 slug tables still apply) |
| [0020](0020-modal-on-list-edit-ux.md) | Modal-on-List Edit UX (URL-State Pattern) | Accepted (partially supersedes 0025 §2.2) |
| [0021](0021-reconciliation-routing.md) | Bank Reconciliation Routing Strategy | Accepted |
| [0022](0022-list-url-source-of-truth.md) | Source of Truth for `list_url` of searchable entities | Accepted |
| [0023](0023-expand-row-actions-registry.md) | Expand `ROW_ACTIONS` registry with transactional verbs | Accepted |
| [0024](0024-strategy-pattern-services.md) | Strategy Pattern + Service Layer (Refactor Fase 3) | Accepted |
| [0025](0025-schema-driven-forms-revert-and-expand.md) | Schema-Driven Forms — Phase 4 revert + blacklist | Accepted (§2.2 superseded by 0020) |
| [0026](0026-entity-bus-realtime-invalidation.md) | Entity-bus WebSocket for realtime query invalidation | Accepted |
| [0027](0027-basedrawer-crud-forms.md) | BaseDrawer as Primary Surface for Embedded CRUD Forms | Accepted |
| [0028](0028-entity-drawer-registry.md) | Global entity-drawer registry + dual-mode drawers (replaces TransactionViewModal) | Accepted |
| [0029](0029-color-system-robustening.md) | Color system robustening — info→blue, neutral accent, fixed L1 / adaptive L2, data-viz palette | Accepted |
| [0030](0030-datatable-compact-variant.md) | DataTable compact variant (CSS Grid for modals/drawers) | Accepted |
| [0031](0031-treasury-account-vs-payment-method-taxonomy.md) | Treasury account vs payment method — two-layer taxonomy (wizard + auto-provision + convergence) | Accepted |
| [0032](0032-check-portfolio-cuenta-puente.md) | Cheques recibidos — cartera con cuenta puente CHECK_PORTFOLIO | Accepted |
| [0033](0033-bank-loans-liabilidad-y-uf.md) | Créditos bancarios — deuda como pasivo + amortización (CLP/UF) | Accepted |
| [0034](0034-credit-card-statement-and-payment.md) | Estado de cuenta y pago de tarjeta de crédito corporativa | Accepted |
| [0035](0035-checks-issued-endorsed.md) | Cheques girados y endosados — modelado de pasivo y circulación | Accepted |
| [0036](0036-centro-de-bancos-y-vencimientos.md) | Centro de bancos y vencimientos — vista consolidada | Accepted |
| [0037](0037-bank-archive-restore.md) | Eliminación de bancos — patrón Archivo | Accepted |
| [0038](0038-check-portfolio-seed.md) | Seed del puente de Cheques en Cartera — pre-cableado de CoA y AccountingSettings | Accepted |
| [0039](0039-removal-of-check-endorsement.md) | Remoción del endoso de cheques recibidos (supersede parcial de 0035) | Accepted |
| [0040](0040-check-bounce-void-invoice-demotion.md) | Demover factura/orden al protestar o anular un cheque | Accepted |
| [0041](0041-loan-treasury-account-type.md) | Loan como `TreasuryAccount` con `account_type=LOAN` y opción REFINANCED | Accepted |
| [0042](0042-credit-card-p0-accounting-close.md) | Cierre P0 contable de tarjeta de crédito propia — cargos reales, idempotencia, reversa transaccional | Accepted |
| [0043](0043-credit-card-purchase-installments.md) | Compras en tarjeta en cuotas (3/6/12) con interés explícito — `CardPurchaseGroup` + schedule francés | Superseded by 0046 (D-1/D-6) |
| [0044](0044-credit-card-partial-payments-and-punitory-interest.md) | Pagos parciales e interés punitorio de tarjeta de crédito propia — `PARTIALLY_PAID` + `card_punitory_monthly_rate` + task mensual | Accepted |
| [0045](0045-loan-charges-penalty-commission-stamp-tax.md) | Cargos configurables de préstamos — mora, comisión de apertura, ITE | Accepted |
| [0046](0046-credit-card-purchase-single-use-statement-installments.md) | Compra con TC propia — uso = 1 movimiento/asiento + cuotas vía cronograma facturado en statement | Accepted |
| [0047](0047-delete-annul-refactor.md) | Refactor borrado → cancelación/anulación — tres patrones de eliminación | Accepted |
| [0048](0048-cancelled-terminal-no-reset-to-draft.md) | CANCELLED es terminal — no se implementa Reset-to-Draft | Accepted |
| [0049](0049-credit-line-model.md) | Modelo CreditLine (Línea de Crédito Rotativa) | Superseded by 0050 |
| [0050](0050-credit-line-overdraft-treasury-account.md) | Refactor CreditLine — sobregiro como overdraft de TreasuryAccount | Accepted |
| [0051](0051-adjust-state-during-render.md) | Adjust State During Render — canonical pattern for state synchronization | Accepted (form initialization superseded by 0098) |
| [0052](0052-purchase-checkout-idempotency.md) | Purchase checkout endpoint in idempotency closed list | Accepted |
| [0053](0053-timestampedmodel-mandatory-base.md) | TimeStampedModel como base obligatoria y resolución de auditoría | Accepted |
| [0054](0054-entity-fields-schema.md) | Entity Fields Schema — declarative field mapping for DataTable / EntityCard / Kanban | Superseded by 0066 |
| [0055](0055-entity-fields-computed-and-icon.md) | Entity Fields — computed type, icon prefix, chipIcon, null-safe status | Superseded by 0066 |
| [0056](0056-card-variant-single-source.md) | Card Variant — Entity Registry as Single Source of Truth | Accepted |
| [0057](0057-placement-unified-column-order.md) | Placement como fuente de verdad unificada para orden de columnas | Accepted (§toColumns parcialmente superseded por 0059) |
| [0058](0058-analytics-server-side-high-volume.md) | Panel analytics con agregación servidor para entidades de alto volumen | Accepted |
| [0059](0059-tocolumns-mirrors-card-ordering.md) | toColumns() mirrors card ordering — list subtitle & header follow card zones | Proposed |
| [0060](0060-flow-cells-tinted-badge.md) | Flow DataCells as square tinted badges | Proposed |
| [0061](0061-datacell-text-default-text-xs.md) | DataCell text primitives default to text-xs | Proposed |
| [0062](0062-datacell-date-time-weights.md) | DateTime DataCell with independent date/time weights | Proposed |
| [0063](0063-pos-session-terminal-source-of-truth.md) | POS session terminal as source of truth (treasury_account snapshot) | Proposed |
| [0064](0064-badge-layer1-categorical-intents.md) | Badge Layer-1 categorical intents (cyan / magenta / yellow / black) | Proposed |
| [0065](0065-datacell-status-ghost-pill-unification.md) | DataCell.Status ghost pill unification (dead variant + ghost typography invariant) | Proposed |
| [0066](0066-entity-fields-discriminated-union.md) | Entity Fields — discriminated-union FieldDef + total type→cell registry | Accepted |
| [0067](0067-entity-fields-placement-surface-and-weight.md) | Entity Fields — placement surface, header-last list order, zone-driven font-weight, numericFlow reintroduced | Accepted |
| [0068](0068-badge-currencyflow-default.md) | Badge default adopts the CurrencyFlow aesthetic (font-sans text-xs font-medium, borderless rounded-sm); supersedes ghost-pill table cells | Proposed |
| [0069](0069-badge-consumer-migration-and-exceptions.md) | Badge consumer migration (zero direct ui/badge imports) + audited justified visual exceptions (bubbles, tag pills, mono codes, callouts, POS density) | Proposed |
| [0070](0070-primary-process-black.md) | Primary = Process Black K100 (placa Key) — ratificación de la decisión de julio | Accepted |
| [0071](0071-ledger-ink-metaphor-carveout.md) | Ledger ink metaphor carve-out (Cyan/Magenta/Yellow in the ledger summary) | Accepted |
| [0072](0072-dead-shared-exports-removal.md) | Removal of dead shared exports (EntityHeader, CardActions, EntityCard.Hero, dead DataCell props) | Accepted |
| [0073](0073-heading-hierarchy-app-shell.md) | Heading hierarchy for app-shell pages (one H1 per module root) | Partially superseded (0079) |
| [0074](0074-module-grid-shared-truthful-status.md) | Shared ModuleGrid component with truthful runtime status | Accepted |
| [0075](0075-motion-compliance-fadein-only.md) | Motion compliance — single shell transition, FadeIn-only entry, global reduced-motion floor | Accepted |
| [0076](0076-productselector-grid-picker-relocation.md) | Product grid family relocated out of the shared barrel and renamed ProductGridPicker | Accepted |
| [0077](0077-treasury-accounts-cache-key-unification.md) | Unify treasury-account data surface and single cache-key namespace | Accepted |
| [0078](0078-datatable-family-facade-split.md) | DataTable family façade-first split (56-prop surface distilled behind a stable API) | Superseded by 0087 |
| [0079](0079-module-navigation-sidebar-erpnext-v16.md) | Module navigation moves from top-bar tabs to a two-column sidebar (ERPNext v16 pattern) | Accepted |
| [0080](0080-document-model-relations-and-navigation.md) | Unified document model — DocumentRef, relation service and canonical document navigation | Accepted |
| [0081](0081-invoice-lines-partial-and-multi-order-invoicing.md) | Invoices own their lines — partial and multi-order invoicing by quantity | Accepted |
| [0082](0082-typography-scale-token-reconciliation.md) | Typography scale reconciliation — semantic tokens, truthful N-levels and shell chrome roles | Accepted |
| [0083](0083-document-sheet-replaces-order-hub.md) | Document sheet replaces the Order Hub — relations tab, lifecycle and in-sheet actions | Accepted |
| [0084](0084-document-status-decoupled-from-payment.md) | Document status decoupled from payment — one field per axis (lifecycle, invoicing, fulfilment, payment) | Accepted |
| [0085](0085-stock-moves-owned-by-business-document.md) | Stock moves owned by the business document — `StockMove.source_document` GFK, `InventoryDocument` reserved for standalone operations | Accepted |
| [0086](0086-document-drilldown-canonical-navigation.md) | Document drilldown navigates to the target's canonical route — URL and module follow the relationship | Superseded by 0100 |
| [0087](0087-entity-view-system.md) | Entity view system — semantic entity definitions + per-surface composition (replaces createEntityFields / AutoEntityCard / DataTable authoring) | Accepted |
| [0088](0088-remove-actionslidebutton.md) | Remove ActionSlideButton — button layer standardized on shadcn Button + ActionButtons (kinetic slide animation retired) | Accepted |
| [0089](0089-fusion-billing-module-into-sales-purchasing.md) | Fin del módulo Facturación — las vistas DTE se mudan a Ventas y Compras | Accepted |
| [0090](0090-documentos-comerciales-listas-propias.md) | Documentos comerciales — un solo tab Documentos por módulo, con cada lista sobre su propia entidad | Accepted |
| [0091](0091-economic-immutability-edit-policy.md) | Economic immutability — documents with posted derivatives are corrected by annul + recreate, enforced by a declarative edit policy | Accepted |
| [0092](0092-productgrid-card-anatomy.md) | ProductGrid card anatomy — one card for POS, calculator and production, driven by a pure view-model | Accepted |
| [0093](0093-choice-card-and-media-top-cards.md) | ChoiceCard y tarjetas con media arriba — un solo lenguaje de selección para los pasos del POS | Accepted |
| [0094](0094-card-anatomy-kit-and-radius.md) | Card anatomy kit + radius system — CardSurface, CardRail, tokens, stacked/inline layouts | Accepted |
| [0095](0095-row-variant-radio-card-entity-view.md) | CardRow variant + RadioCard removal + entity-view migration to CardSurface | Accepted |
| [0096](0096-wizard-step-rail.md) | Wizard step rail redesign — numbered nodes, connector, a11y, detail on active | Accepted |
| [0096](0096-light-choice-card-and-inline-layout.md) | ChoiceCard light variant + CardSurface inline layout fix | Accepted |
| [0097](0097-card-family-roles-and-surface-tokens.md) | Familia de cards — roles de superficie, layouts, rail único y tokens de superficie | Proposed |
| [0098](0098-form-reset-layout-effect.md) | Form initialization resets in a layout effect (React 19 cross-component update rule) | Accepted |
| [0099](0099-work-order-rail-status-board.md) | Work order rail as a status board — per-stage evidence, blockers, progress and collapse | Accepted |
| [0100](0100-document-drilldown-stack-without-navigation.md) | Document drilldown stacks over the origin list — origin list and module kept; unsaved-changes guard | Accepted (breadcrumbs, `?stack=` and pins superseded by 0101) |
| [0101](0101-workspace-tab-bar.md) | Workspace tab bar — page navigation plus per-page ephemeral document and tool tabs | Proposed |
| [0102](0102-work-order-stage-graph-owned-by-server.md) | Work order stage graph owned by the server — applicable stages, cancellation through annulment, merged stage_data | Proposed |
| [0103](0103-mobile-navigation-sheet-exception.md) | Mobile navigation sheet is an authorized SheetContent exception | Proposed |
| [0104](0104-rbac-action-permissions-roles-teams.md) | RBAC — action_permissions dict, bundle taxonomy, GroupProfile (puestos y equipos) | Proposed |
| [0104](0104-labeled-switch-transparent-container-presets.md) | LabeledSwitch presets use transparent container backgrounds and tinted rings in both states | Proposed |
| [0105](0105-notched-field-legends-over-rings.md) | Notched field legends stay above rings with an opaque surface-matched backing | Proposed |
| [0106](0106-product-create-and-continue.md) | Product creation continues into optional setup | Proposed |
| [0108](0108-workflow-approval-decisions.md) | Workflow approval decisions are server-owned | Proposed |
| [0109](0109-pos-cash-ledger-expected-cash.md) | POS cash ledger — expected cash derived from treasury account movements | Proposed |
| [0110](0110-crud-form-selection-group.md) | Unified card selection for CRUD forms | Proposed |
| [0111](0111-entity-comments.md) | Entity comments — threads, mentions and notifications on any entity | Proposed |
| [0112](0112-master-data-optional-pagination.md) | Master data lists — opt-in pagination for unbounded catalogs | Proposed |
| [0113](0113-server-side-group-counts.md) | Server-side group counts for collections above the grouping cap | Rejected (limitation accepted) |
| [0114](0114-remove-contacts-customers-suppliers-endpoints.md) | Remove unbounded contacts customers and suppliers endpoints | Accepted |
| [0115](0115-materialized-account-posted-totals.md) | Materialized posted totals on accounting accounts | Accepted |
| [0116](0116-config-catalog-manage-only.md) | Taxonomía de acceso a entidades de configuración y datos maestros — settings singleton y datos maestros requieren `{app}.manage` para escritura y `{app}.read` para lectura | Accepted |
| [0117](0117-minimal-user-in-task-responses.md) | Usuario mínimo embebido en las respuestas de tareas — `assigned_to_data`, `created_by_data` y `completed_by_data` exponen solo `id`, `username`, `first_name` y `last_name` | Accepted |
| [0118](0118-zero-n-plus-one-by-behavior-and-ci-gate.md) | Zero N+1 por comportamiento, precarga acotada y gate de CI — el conteo de queries no crece con las filas, se precarga solo lo que se lee, lectura y escritura no comparten valores calculados, y `ci_gate` bloquea el CI | Accepted |
| [0119](0119-dividend-payment-safeguards.md) | Protecciones del pago de dividendos — idempotencia en el pago masivo, y fondos y período abierto en el pago masivo y el individual | Accepted |
| [0122](0122-remove-pos-pin.md) | Eliminación del PIN de POS — sin campo `pos_pin`, sin endpoint `change-pin` ni `PINPadModal`; el vendedor es el usuario autenticado | Accepted |
| [0123](0123-pos-terminal-list-authenticated.md) | Listado de cajas POS legible por cualquier usuario autenticado — `GET pos-terminals/` (list) requiere solo autenticación; el resto conserva RBAC | Accepted |
| [0124](0124-pos-payment-selector-reads.md) | Lecturas del selector de cobro POS para usuarios autenticados — métodos permitidos de la caja y listado de bancos (sin ejecutivos salvo `view_bank`) | Accepted |
| [0125](0125-pos-session-mode-identified-operator.md) | Modo de caja multiusuario y operador identificado — `POSSession.mode`, pase de operador por transacción, seguimiento por paso en la orden; primera edición sin PIN (registro de buena fe) | Accepted |
| [0126](0126-pos-session-report-realtime.md) | Informe X/Z de la sesión POS en tiempo real — `treasury.possession` en el Entity Bus, broadcast desde movimientos y ventas, sin caché del resumen | Accepted |
| [0127](0127-pos-session-opening-fullscreen-touch.md) | Apertura y cierre de sesión POS a pantalla completa — `POSTopBar`/`POSStepper`/`POSFlowLayout` compartidos con la venta, motivo y cuenta como pasos táctiles, `ChoiceCard size="touch"` | Accepted |
| [0128](0128-pos-justify-options-read.md) | Motivos y cuentas de justificación de efectivo legibles por el cajero — `GET /treasury/pos-sessions/justify_options/` | Accepted |
| [0129](0129-pos-close-cash-out-transfer-vs-withdrawal.md) | Efectivo al cerrar la caja — dejar, traspasar (a caja o banco) o retirar con motivo (socio / otro egreso), dentro de la sesión después del arqueo, con validaciones | Accepted |
| [0130](0130-pos-cash-difference-accounts.md) | Diferencias de efectivo del POS contra la cuenta de su motivo (o sobrante/faltante de caja), sin caer en CxC/CxP | Accepted |
| [0131](0131-pos-partner-withdrawal-requires-partner.md) | El retiro de socio en el POS siempre nombra al socio (cierre y diferencias) | Accepted |
| [0132](0132-socios-ficha-y-superficie-de-acciones.md) | El socio es una entidad propia con ficha (`PartnerDrawer`), feature `partners` y una única superficie de acciones | Accepted |
| [0133](0133-ficha-socio-estilo-pos.md) | La ficha de socio sigue el patrón de la ficha POS: 6 pestañas, alertas del backend (`partner_overview`) y acciones por `placement` | Accepted |
| [0134](0134-wizard-f29-unificado-y-checklist-accionable.md) | El F29 se resuelve en un wizard unificado (fase derivada del estado) y el checklist de cierre contable es accionable | Accepted |
| [0135](0135-subcuentas-contables-por-socio.md) | Toda cuenta contable de socio se contabiliza en una subcuenta por socio | Accepted |
| [0136](0136-section-compartida.md) | `Section` compartida reemplaza FormSection, SummarySection y PendingChecklist | Accepted |
| [0137](0137-variante-embebida-collection.md) | Variante embebida de `Collection` (marco, vacío en columnas y «Mostrar más») | Accepted |
| [0138](0138-registro-dte-local-con-control-fiscal-externo.md) | El registro DTE local es la fuente contable; el RCV y las ventas TUU son control fiscal externo que se cuadra contra él | Accepted |
| [0139](0139-cuadre-boletas-rcv-via-tuu-y-reloj-de-depuracion.md) | Las boletas del RCV se cuadran una a una vía la venta TUU (día + monto, en orden); reloj de depuración para desarrollo | Accepted |
| [0140](0140-emision-automatica-de-boletas-desde-tuu-y-rcv.md) | Boletas y comprobantes nacen en borrador y se emiten automáticamente con el folio del RCV o el id de TUU; cuadre cada 10 min y sincronización TUU con intervalo | Accepted |
| [0141](0141-cuadre-unificado-por-grupo.md) | El cuadre es un solo registro por grupo (documento ERP, pagos TUU, registros RCV) que el motor resuelve cada 10 minutos; sin vínculos por pares ni recálculo manual | Accepted |
| [0142](0142-escala-unificada-fluida-densidad-y-puntero.md) | Escala unificada: tipografía fluida (Utopia), espaciado y alturas de control dirigidos por un dial (densidad × puntero) en atributos CSS | Accepted |
| [0143](0143-wizard-de-notas-sobre-drawer-layout.md) | Wizard de notas NC/ND sobre Drawer + DrawerLayout (patrón de compra); el hook es la única fuente del paso | Accepted |
| [0144](0144-capacidades-y-stock-flow-en-insights-de-producto.md) | El análisis de producto se adapta a las capacidades del producto; `stock_flow` reemplaza `kardex` en `insights` | Superseded by 0150 |
| [0145](0145-precio-y-margen-por-producto.md) | Margen real e impacto de reglas de precio por producto; endpoint `sales-impact` e ingresos de `insights` netos de descuentos | Accepted |
| [0146](0146-rendimiento-de-fabricacion-por-producto.md) | Rendimiento de fabricación por producto; endpoint `production-performance` (costo real vs BOM, desviación de insumos, etapas, margen por OT) | Superseded by 0150 |
| [0147](0147-decisiones-de-abastecimiento-por-producto.md) | Decisiones de abastecimiento por producto; endpoint `sourcing` (fabricar vs comprar y uso como insumo con sensibilidad) | Superseded by 0150 |
| [0148](0148-rotacion-cobertura-y-suscripciones-por-producto.md) | Rotación, cobertura y suscripciones por producto; endpoint `operations` | Superseded by 0150 |
| [0149](0149-metric-card-system.md) | Sistema de cards de métrica: `Metric`, `MetricStrip` y `ChartCard` reemplazan a `StatCard` (valores en JetBrains Mono, densidad compacta, tono solo con significado) | Accepted |
| [0150](0150-analisis-de-producto-por-bloque-y-periodo.md) | Análisis de producto por bloque, con período único en el riel y capacidades separadas (`capabilities`); segmento solo interno | Accepted |
| [0151](0151-bruto-autoridad-unica-del-precio-de-venta.md) | El bruto es la única autoridad del precio de venta; el neto se deriva siempre con `accounting/vat.py` (espejo `lib/vat.ts`), el frontend no recalcula precios y un `ci_gate` bloquea aritmética de IVA fuera de esos módulos | Accepted |
| [0152](0152-pestanas-de-registro-multiples-por-entidad.md) | Un registro = una pestaña: las filas abren pestañas por `openEntity` (varias por entidad, título con sufijo); `?selected` solo enlace profundo; reemplaza ADR-0101 §6 y §12 | Accepted |
| [0153](0153-pos-pila-de-entidades-cubre-al-panel.md) | POS: toda entidad enlazada se apila y se dibuja en línea dentro del drawer de ventas (`DrawerScope.inline`) con «Volver», sin límite de niveles; reemplaza el punto 2 de ADR-0121 | Proposed |
| [0154](0154-employee-archivo-is-active.md) | Employee migra de `status` ACTIVE/INACTIVE al patrón Archivo (`is_active`): listado solo activos por defecto, DELETE 405, acciones archive/restore; sale de `ARCHIVO_EXEMPT` | Accepted |
| [0155](0155-hr-relations-window.md) | Dominio documental `hr` (RRHH) y ventana reciente `window=recent\|all` en relaciones: default `all`, la pestaña pide `recent` con «Ver más»; pestaña Relaciones en los drawers de RRHH | Accepted |
| [0156](0156-hr-employee-movements.md) | Anticipos, pagos de remuneración y préstamos se unifican en `EmployeeMovement` asignable (total o parcial) a liquidaciones; préstamos con cuota fija e interés mensual/anual; saldo único `payroll_balance`; `SalaryAdvance` se retira | Accepted |
| [0157](0157-design-system-doc-consolidation.md) | Consolidación del design system: `DESIGN.md` única entrada (retira `design-system.md`, nace `geometry-surfaces.md`), contratos alineados al código, receta `fadeInClass()` y ratchets de diseño en 0 | Accepted |
| [0158](0158-barra-de-coleccion-unificada.md) | Barra de colección unificada: consulta declarada en `defineEntity.query`, una barra de comandos (ícono + valor) para todas las entidades, solo vistas predefinidas, agrupación y facetas en servidor, analítica en modal; reemplaza `unified-searchbar.md` | Accepted |
| [0159](0159-collection-seleccion-controlada-tono-y-arrastre.md) | `Collection`: selección controlada, tono de fila semántico, arrastrar y soltar por fila y elección en el dock de selección; migran conciliación bancaria y mapeo de cuentas y se borra `DataTable` | Accepted |
| [0160](0160-control-de-periodo-y-barra-de-informes.md) | `PeriodPicker`: un control de período (presets + Desde/Hasta, popover) para listas, informes y drawers; `ReportToolbar` como barra de comandos con «Comparar con» relativo; se retira `DateRangeFilter` | Accepted |
| [0161](0161-bandeja-entrada-overlay-derecha.md) | Bandeja de entrada como overlay bloqueante a pantalla completa desde la derecha; se retira la repulsión del canvas y del `ActionDock` | Accepted |
| [0162](0162-sidebar-unico-y-modulos-como-primer-nivel.md) | Sidebar de una sola columna con logo + nombre de la empresa en la cabecera, módulos como primer nivel, utilidades globales juntas y Configuración/Cuenta en el pie; reemplaza ADR-0079 §1 y enmienda 1.6 | Accepted |
| [0163](0163-precio-de-venta-como-reglas.md) | El precio de venta es una regla de precio: base obligatoria (fija, abierta o recargo de variante) + ajustes, `Product` sin columnas de precio, un solo motor puro con desempate determinista y un solo punto de edición en el drawer de producto; enmienda ADR-0151 en sus campos autoritativos | Accepted |
| [0164](0164-editor-de-precio-unico-sin-vista-de-reglas.md) | El precio de venta se edita en un solo componente del producto (base como primera fila de la tabla de ajustes); se retiran la vista «Reglas de Precios», su drawer y hooks; los enlaces a una regla abren su producto | Accepted |
| [0165](0165-presentacion-como-toggle-group-y-columnas-aparte.md) | La presentación de una colección es un toggle group segmentado (`LayoutToggle`) y las columnas visibles tienen su propio desplegable (`ColumnsMenu`); variante `segmented` de `ToggleGroup` | Accepted |
| [0166](0166-qr-internos-escaneo-de-documentos.md) | Los documentos impresos llevan un QR interno `ERP<código><id>` (solo letras y dígitos) que el lector USB abre: pestaña en el dashboard, OV en el POS; escanear solo abre | Accepted |
| [0167](0167-codigo-de-barras-code128-por-defecto.md) | Los códigos de documentos impresos usan Code 128 por defecto (lectores 1D); el QR queda detrás de `DOCUMENT_CODE_SYMBOLOGY` / `NEXT_PUBLIC_DOCUMENT_CODE_SYMBOLOGY`; enmienda ADR-0166 §5 | Accepted |
| [0168](0168-navegador-unico-de-documentos.md) | Un solo navegador de documentos: `useNavigator` (`open`/`go`/`hrefFor`) abre todo «otro documento»; `?open=label:id` es el único enlace profundo y lo lee `GlobalModalProvider`; el backend no emite URLs de documento (`open_as`); se eliminan `/d/`, `?selected` y las páginas `[id]` redirectoras; enmienda ADR-0080 §3/§6, ADR-0152 y ADR-0020 | Accepted |
| [0169](0169-salida-documental-marco-bloques-plantillas.md) | Salida documental única: hoja Carta (A4/Oficio opcionales) desde un marco común con bloques y cinco arquetipos; cuatro plantillas completas elegibles en Empresa → Documentos; color de marca; textos fijos de OV/OC/OT con copia al confirmar; un endpoint `documents/{label}/{id}/pdf/` y `useDocumentOutput`; 80mm solo en el POS; se retiran ReportLab para documentos, el PDF masivo de OT y la impresión de datos maestros; reemplaza el templating de `export-formats.md` | Accepted |
| [0170](0170-marco-unico-drawers-de-entidades.md) | Marco único `EntityDrawer` para los drawers de entidades con cinco arquetipos (catálogo, ficha maestra, documento, registro del sistema, libro); modo vista/edición según permiso y `EditPolicy` con el motivo visible; `edit_lock` en el detalle; enmienda `component-drawer.md` y `component-document-sheet.md` | Accepted |
| [0171](0171-acciones-de-registro-fila-y-drawer.md) | Acciones de registro con una sola definición para la fila y el ⋮ del drawer: superficie por acción, `toDrawerItems`, `useRecordActions` con el permiso aplicado igual en ambas, confirmación en `use<X>RecordActions`; enmienda `component-entity-drawer.md` y `component-entity-view.md` | Accepted |
| [0172](0172-ritmo-de-formularios-formstack-formgrid.md) | Ritmo único de formularios: escala de espaciado (campos 16 px, secciones 32 px, margen del cuerpo `p-6`), `FormStack` y `FormGrid` (4 columnas en drawers y modales, 12 en páginas), y prueba de contrato por arquetipo con ratchet; enmienda `form-layout-architecture.md` y `component-entity-drawer.md` | Accepted |
| [0173](0173-modales-sin-separadores.md) | Modales sin separadores visibles entre cabecera, cuerpo y pie por defecto; elimina overrides locales redundantes y añade enforcement | Proposed |
| [0174](0174-ajustes-en-section-row.md) | Ajustes con autosave en `Section.Row` (con `stackControl` para controles anchos); formularios de alta o edición con `Section.Header`; enmienda `component-section.md` | Proposed |
| [0175](0175-autosave-ediciones-en-vuelo-y-datos-del-servidor.md) | `useAutoSaveForm` reenvía lo editado durante un guardado, no trata los datos del servidor como edición y exporta `zodValidate`; enmienda `autosave-contract.md` | Proposed |
| [0176](0176-fuente-unica-de-reglas.md) | `GOVERNANCE.md` es la fuente única de reglas, cada una con estado (`verificada` / `sin-verificar`) y control; los objetivos van aparte; retira G2, G28, G37, G50 y los controles declarados que no existían | Accepted |
| [0177](0177-integridad-de-asientos-como-regla.md) | Los controles de asientos contables quedan como reglas verificadas G59 (publicar por `post_entry`) y G60 (asiento cuadrado y completo) | Accepted |
| [0178](0178-f29-sin-movimiento-sin-asiento.md) | Una declaración F29 sin montos se registra sin asiento, marcada `no_movement`, y queda bloqueada igual | Accepted |
| [0179](0179-idempotencia-por-usuario-y-recurso.md) | La respuesta idempotente guardada solo se reutiliza para el mismo usuario y la misma ruta; si no, 409 | Accepted |
| [0180](0180-trinquete-de-ciclos-de-importacion.md) | Ciclos de importación del frontend: trinquete por listas (F0-F5) y, al vaciarlas, una sola comprobación de cero componentes cíclicas en ejecución (G61) | Accepted |
| [0181](0181-navegacion-y-consultas-de-selectores-en-la-capa-generica.md) | F3 de #496: la capa genérica deja de importar features (navegación en `lib/navigation`, consultas y APIs genéricas en `/hooks`, drawers con `lazy`); 732 → 278 archivos en ciclo | Accepted |
| [0182](0182-sufijos-semanticos-sin-surface.md) | Se amplía la lista de sufijos de G11 con 11 sufijos semánticos de componentes sin surface (`Choice`, `Cell`, `Row`…); la regla `naming/component-suffix` y `naming-conventions.md` quedan alineadas | Accepted |
| [0183](0183-layout-y-margen-unico-de-paginas.md) | Layout y margen único de páginas de módulo: `<PageContainer className="flex flex-col">` + wrapper flex obligatorio en cada módulo, prohibido anidar `PageContainer` o añadir paddings exteriores en vistas hijas, `TabsContent` con `mt-0`, skeletons alineados y prueba de contrato; enmienda `module-layout-navigation.md`, `density-system.md`, `component-skeleton.md` y `component-contracts.md` | Accepted |
| [0184](0184-variante-unstyled-de-button.md) | `Button variant="unstyled"`: mismo DOM que `<button>` para controles que no son botones de acción; se retiran los `<button>` nativos que quedaban | Accepted |
| [0185](0185-eslint-sin-advertencias.md) | Cierre de #495: `npm run lint` falla con una sola advertencia (`--max-warnings 0`); se retiran el trinquete y su línea base, `no-explicit-any` pasa a `error` y G1, G4, G19 y G32 quedan verificadas | Accepted |
| [0186](0186-alta-manual-de-asientos-validada.md) | El alta y la edición manual de asientos validan las líneas en el servidor; estado y origen dejan de aceptarse del cliente (#561) | Accepted |
| [0187](0187-numeracion-de-asientos-sin-huecos.md) | Numeración de asientos con contador bloqueado y sin huecos; los asientos se anulan en vez de borrarse; enmienda `deletion-policy.md` (#566) | Accepted |
| [0188](0188-numeracion-de-documentos-con-contador.md) | Numeración de documentos (`SequenceService`) con contador bloqueado por modelo; borrar un documento puede dejar hueco (#573) | Accepted |
| [0189](0189-permisos-por-excepcion-declarada.md) | Excepciones al permiso estándar declaradas con motivo (G40); sesiones de caja sin escritura genérica y operación con `treasury.add_treasurymovement` (#490) | Accepted |
| [0190](0190-controles-g11-g31-g43-g47.md) | Controles para G11, G31, G43 y G47; cambia el texto de G31 / I4 (#490) | Accepted |
| [0191](0191-lectura-de-sesiones-de-caja.md) | Leer sesiones de caja exige `view_possession` o `add_treasurymovement`; mismo criterio en su PDF y tópico en vivo (#575) | Accepted |
| [0192](0192-reloj-de-depuracion-solo-dev-y-superusuario.md) | Reloj de depuración cerrado a dev/pruebas, superusuario y build de pruebas: 404 uniforme, flag en settings, `core.E001` y `NEXT_PUBLIC_DEBUG_TOOLS`; enmienda ADR-0139 D4 | Accepted |
| [0193](0193-quien-abrio-la-caja-puede-identificarse-para-cerrarla.md) | Para cerrar (`SESSION_CLOSE`), quien abrió la caja es operador elegible aunque no cree ventas; `operators` filtra por propósito (#576) | Accepted |
| [0194](0194-retiro-del-permiso-de-cierre-de-caja.md) | La caja la cierra quien la abrió o un superusuario; se retira `treasury.close_possession` y el test de permisos evalúa la vista (#576) | Accepted |
| [0195](0195-quien-se-une-hereda-el-modo-de-caja.md) | Quien se une a una caja POS hereda el modo de quien la abrió; `join_session` deja de recibir `mode` y la sesión expone `opener_mode` (#590) | Accepted |
| [0196](0196-respuesta-ligera-de-sesiones-de-caja.md) | Las sesiones de caja envían una caja ligera en `terminal_details` y el listado no lleva `cash_movements` (#592) | Accepted |
| [0197](0197-lectura-de-la-bitacora-de-acciones.md) | Leer la bitácora de acciones (`action-logs/`) exige `core.view_actionlog` (#581) | Accepted |
| [0198](0198-integraciones-en-configuracion-global.md) | SimpleAPI y TUU se configuran en Configuración Global → Integraciones; la key TUU sigue en el proveedor y se quita con `DELETE terminal-providers/{id}/api-key/` | Accepted |
| [0199](0199-columnas-comunes-de-api-keys.md) | Las API keys de SimpleAPI y TUU muestran las mismas columnas; `terminal-providers/` agrega `masked_key` y `used_this_month` | Accepted |
| [0200](0200-apuntes-publicados-inmutables.md) | Los apuntes de un asiento publicado, cerrado o de reversión no se crean, cambian ni borran; lo imponen señales de `JournalItem` (#600) | Accepted |
| [0201](0201-cobrar-en-caja-exige-pertenecer.md) | Vender o cobrar en una sesión de caja exige haberla abierto o unirse a ella y tener `add_treasurymovement`; regla única en `POSService` (#578) | Accepted |
| [0202](0202-totales-de-documentos-como-regla-medida.md) | Reglas D1a-D1c de totales de documentos emitidos en `core/document_integrity.py`; solo informe en `audit_document_integrity`, sin bloqueo en CI (#488) | Accepted |
| [0203](0203-stock-y-cartolas-en-la-auditoria.md) | Stock contra movimientos (S1, S1b, S2, umbral) y saldo de cierre de cartolas (T2, aviso) en `audit_document_integrity`; sin bloqueo en CI (#488) | Accepted |
| [0204](0204-modo-de-cumplimiento-por-linea.md) | Modo de cumplimiento de fabricación (`QUICK`/`WORKSHOP`) por línea de venta, congelado al confirmar; Express pasa a ser un permiso del producto (#402) | Accepted |
| [0205](0205-entorno-de-pruebas-en-oracle-con-imagenes-y-despliegue-por-consulta.md) | Entorno de pruebas en Oracle Cloud Always Free: imágenes multiarquitectura en GHCR, despliegue por consulta (pull), Cloudflare Tunnel + Access y aprovisionamiento con `bootstrap-vm.sh` | Accepted |
| [0209](0209-una-region-un-duenio-skeleton-de-carga.md) | Una región, un dueño: el skeleton de carga de una ruta con colección lo dibuja solo `Collection.View`; `loading.tsx` dibuja solo chrome | Accepted |
| [0210](0210-el-toggle-de-vista-sale-de-lo-que-collection-view-renderiza.md) | El toggle de vista sale de las superficies que `Collection.View` renderiza (table, y card si recibe `card`), no de `viewPolicy`; `kanban`/`timeline` por `Toolbar views` |
| [0212](0212-accountselector-acota-por-rama-del-plan.md) | `AccountSelector` acota por rama del plan de cuentas (`codePrefix`) | Accepted |
| [0213](0213-alta-de-banco-en-una-sola-transaccion.md) | Alta de banco con sus cuentas y tarjetas en una sola transacción (`banks/onboard/`) | Accepted |
| [0214](0214-riel-de-pasos-sin-linea-conectora.md) | Riel de pasos sin línea conectora (`WizardStepsSidebar`, sin `showConnector`) | Accepted |
| [0215](0215-tipos-de-producto-por-atributo-y-contrato-recurrente.md) | Tres tipos de producto (Bien, Fabricable, Servicio) decididos por atributo; la recurrencia pasa a un contrato `Subscription` con una OC por período (#611) | Accepted |
| [0216](0216-cierres-gestion-integral.md) | Cierres como pantalla de trabajo por ejercicio y mes; resumen de cierre en `accounting-periods/overview/` | Proposed |
| [0217](0217-cierre-anual-sin-asiento-de-apertura.md) | El cierre anual no genera asiento de apertura; la reapertura fecha los reversos como el original (#728, #729) | Proposed |
| [0218](0218-superficie-de-modales-con-etapas-y-paneles.md) | Superficie única en modales: `bg-card` en asistentes y modales con `DrawerLayout` | Proposed |
| [0219](0219-mesa-de-conciliacion-en-modal.md) | La mesa de conciliación es un modal `2xl`; `Collection.Toolbar` admite `leading` (reemplaza el punto 5 de ADR-0112) | Proposed |
| [0220](0220-wizard-de-compra-en-modal.md) | El wizard de compra es un modal; el paso de proveedor permite crear contactos (reemplaza en parte ADR-0143) | Proposed |
| [0221](0221-varios-codigos-de-barras-por-producto.md) | Un producto tiene varios códigos de barras, distintos de su SKU | Proposed |
| [0222](0222-registro-por-documento-de-la-importacion-rcv.md) | La importación RCV registra qué hizo con cada documento; códigos `RCV` / `IRCV` | Proposed |
| [0223](0223-los-datos-se-cargan-en-el-cliente.md) | Los datos se cargan en el cliente; el adelanto desde el servidor es una excepción medida (#547) | Proposed |
| [0224](0224-abonos-de-terminal-semiautomaticos.md) | Abonos de terminal semiautomáticos, agrupados por ID de abono (#751) | Proposed |
| [0225](0225-retiro-de-los-lotes-de-terminal.md) | Se retiran los lotes de terminal (`TerminalBatch`); los abonos los reemplazan (#751) | Proposed |
| [0226](0226-consumidor-unico-de-adjuntos.md) | Un solo consumidor de adjuntos con tres fuentes (archivo, Nextcloud, entidad del ERP) (#768) | Proposed |
| [0228](0228-abrir-nextcloud-en-el-cliente-local.md) | Abrir archivos de Nextcloud en el cliente de sync (nc://) con conexión única por persona (#775) | Proposed |
| [0227](0227-nextcloud-como-fuente-de-adjuntos.md) | Nextcloud como fuente de adjuntos por referencia, con cuenta de servicio (#767, #768) | Proposed |
| [0229](0229-ciclo-de-aprobaciones-de-etapa-ot.md) | Requisitos y ciclo de vida de las aprobaciones de etapa de la OT | Proposed |
| [0230](0230-tabla-de-lineas-de-fabricacion.md) | Tabla única para materiales y tercerizados de una fabricación | Proposed |
| [0231](0231-modal-3xl.md) | Tamaño `3xl` de modal | Proposed |
| [0232](0232-escala-superficies-oscuro-y-foco.md) | Escala de superficies del modo oscuro y anillo de foco opaco | Proposed |
| [0233](0233-estados-y-nombres-de-pestanas.md) | Estados, nombres y desbordamiento de las pestañas de trabajo | Proposed |
| [0234](0234-ot-modal-sin-pestana.md) | La OT es un modal y no ocupa pestaña | Proposed |
| [0235](0235-riel-colapsable.md) | Riel de módulos colapsable y etiquetas cortas | Proposed |
| [0236](0236-pulido-por-pantalla-tarjetas-formularios-foco.md) | Franja de tarjeta solo con imagen, rojo como excepción y foco inicial del drawer | Proposed |
| [0237](0237-productos-equivalentes-en-ldm.md) | Productos equivalentes (sustitutos) por línea de LdM | Accepted |
| [0238](0238-nombre-y-datos-de-las-variantes.md) | Nombre completo de las variantes y datos que toman de su plantilla | Accepted |
| [0239](0239-lista-revisada-de-variantes.md) | Lista revisada de variantes y atributos comunes por plantilla | Accepted |
| [0240](0240-las-plantillas-no-se-usan-en-documentos.md) | Las plantillas no se compran ni se usan como material | Accepted |
| [0241](0241-convertir-un-producto-en-plantilla.md) | Convertir un producto existente en uno con variantes | Accepted |
| [0242](0242-inicio-segun-permisos.md) | El inicio depende de los permisos de la persona | Proposed |
| [0243](0243-pestanas-texto-neutro-tinta-en-la-barra.md) | Las pestañas tiñen solo la barra; el texto usa `foreground` | Accepted |
| [0244](0244-modo-tactil-con-cualquier-puntero-tactil.md) | El modo táctil se activa con cualquier puntero táctil, también en teléfonos | Accepted |
| [0245](0245-filas-de-tabla-de-32-px.md) | Alturas reales de las filas de tabla: padding de 6 px; 32-34 px sin controles, 40 px con botón de acciones, 49 px con dos líneas | Accepted |
| [0246](0246-pantalla-hoy.md) | La pantalla «Hoy» y los datos de «mi trabajo» | Proposed |
| [0247](0247-una-region-una-silueta.md) | Una región, una silueta: solo dibuja la carga quien conoce la forma final | Accepted |
| [0248](0248-reglas-de-precio-para-algunas-variantes.md) | Reglas de precio para algunas variantes | Accepted |
| [0249](0249-alcance-de-la-analitica-al-pie.md) | El alcance de la analítica va al pie y solo con filtros | Accepted |
| [0250](0250-tamano-workspace-para-modales.md) | Tamaño `workspace` para configuración, perfil y analítica | Accepted |
| [0251](0251-las-colecciones-reciben-el-error.md) | Las colecciones reciben el error, no un booleano | Accepted |
| [0252](0252-drawers-sobre-un-modal.md) | Un drawer abierto desde un modal se ancla a la pantalla | Proposed |
| [0253](0253-emitido-separado-de-reservado.md) | Las líneas de orden separan lo emitido de lo reservado | Accepted |
| [0254](0254-costo-unitario-de-compra-con-dos-decimales.md) | El costo unitario de compra admite dos decimales | Proposed |
| [0255](0255-notas-en-modal.md) | El asistente de NC/ND es un modal y busca en el SII por el tipo de la nota | Proposed |
| [0256](0256-fecha-del-documento-del-sii.md) | Un documento registrado desde el SII lleva su fecha de emisión | Proposed |
| [0257](0257-confirmar-oc-con-el-asistente.md) | Una OC en borrador se confirma con el asistente de compra | Proposed |
| [0258](0258-fichas-sin-vista-previa-del-pdf.md) | La ficha de un documento ofrece Imprimir y Descargar PDF, sin vista previa | Accepted |
| [0259](0259-libro-mayor-en-la-ficha-de-cuenta.md) | El libro mayor de un informe se abre en la pestaña de la cuenta, con el mismo período | Accepted |
| [0260](0260-descuentos-en-el-borrador-del-pos.md) | El borrador del POS guarda los descuentos de la venta | Proposed |
| [0261](0261-descuentos-visibles-en-fichas-y-pdf.md) | Las fichas y los PDF de venta muestran los descuentos | Proposed |
| [0262](0262-bandeja-tarjeta-unica-y-codigo-del-registro.md) | La bandeja solo abre registros y muestra su código; la decisión se toma en lo que abre | Proposed |
| [0263](0263-selector-de-variantes-siempre-en-lista.md) | El selector de variantes es siempre una lista | Accepted |
| [0264](0264-ficha-del-cuadre-en-paneles.md) | La ficha del cuadre son paneles con tablas de candidatas y muestra cómo quedaría al guardar | Accepted |
| [0265](0265-cobro-de-cheques-propios.md) | Cobrar un cheque propio registra la salida del banco | Proposed |
| [0266](0266-socios-en-bienes.md) | Aportes de socios en bienes al valor acordado, retiros al costo del producto | Accepted |
| [0267](0267-retiro-de-la-ruta-antigua-de-notas.md) | Las notas de crédito y débito se crean solo con el asistente; se retira `register_note` | Proposed |
| [0268](0268-retiro-de-api-y-componentes-sin-uso.md) | Retirar rutas de API, componentes y hooks de contrato que nadie usa | Accepted |
| [0269](0269-impacto-de-anular-una-ot.md) | Mostrar qué afecta anular una OT antes de confirmarlo | Accepted |
| [0270](0270-limite-de-complejidad.md) | Límite de complejidad por función, con las excepciones actuales congeladas | Proposed |
| [0271](0271-una-sola-fuente-de-asientos.md) | Una sola fuente de asientos contables por tipo de documento | Accepted |
| [0272](0272-fechas-civiles-e-instantes.md) | Fechas civiles e instantes, un solo criterio para el día de negocio | Accepted |
| [0273](0273-avisos-del-carrito-en-la-linea.md) | Los problemas del carrito se explican y se resuelven en la línea | Proposed |
| [0274](0274-pos-responde-al-instante.md) | El POS responde al instante y confirma en segundo plano | Proposed |

> **Lint:** este índice debe coincidir 1-a-1 con los archivos `NNNN-*.md` presentes en este directorio. Cualquier ADR nuevo o renombramiento exige actualizar también esta tabla.

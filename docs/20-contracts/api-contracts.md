---
layer: 20-contracts
doc: api-contracts
status: active
owner: backend-team
last_review: 2026-12-08
stability: contract-changes-require-ADR
---

# API Contracts

Backend REST surface under `/api/`. Every endpoint has request schema, response schema, auth, rate limit. Change = ADR + coordinated frontend update.

## Global conventions

- Base URL: `/api/[app]/` (excepción: `finances` usa `/api/finances/api/...` — ver sección finances).
- Auth: JWT `Authorization: Bearer <access>` on all except `/api/token/*` y `/api/logout/`.
- Content-Type: `application/json` (except uploads).
- Pagination: DRF page-number — `?page=N&page_size=M` (default `page_size=50`, max `200`). Response: `{ count, next, previous, results }`. **Activa globalmente** via `REST_FRAMEWORK.DEFAULT_PAGINATION_CLASS = core.api.pagination.StandardResultsSetPagination` (`config/settings.py`). Contrato cruzado backend↔hook↔DataTable: [pagination-contract.md](./pagination-contract.md). Excepciones documentadas (endpoints que devuelven `T[]` plano): ver [pagination-contract.md](./pagination-contract.md).
- Filtering: `django_filter` query params.
- Ordering: `?ordering=field,-other`.
- Errors: DRF standard — `{ detail }` or `{ field: [msg] }`, vía `core.api.exceptions.erpgrafico_exception_handler`.
- Permisos: `core.api.permissions.StandardizedModelPermissions` por defecto.

## Serializer Integrity & Performance (Zero N+1)

El contrato completo es [zero-n-plus-one-policy.md](../90-governance/zero-n-plus-one-policy.md) (ADR-0118). Lo esencial para quien expone un endpoint:

*   **Comportamiento:** el número de queries de un listado no crece con sus filas, sea cual sea el camino. Un serializer no ejecuta queries ORM y las propiedades del modelo que consultan también cuentan.
*   **Precarga:** un selector precarga lo que la respuesta lee, y nada más. Los valores calculados (`annotated_*`) y los `Prefetch` filtrados son solo para respuestas, no para escrituras.
*   **Datos embebidos:** declarar los campos que se exponen. Un `object (XSerializer)` en este documento describe el estado actual, no una recomendación: reutilizar un serializer completo arrastra sus queries y su payload (ADR-0117).
*   **Serializers anidados:** una instancia por respuesta, nunca por fila.

## Status codes

| Code | Meaning |
|------|---------|
| 200 | OK (GET, PATCH) |
| 201 | Created (POST) |
| 204 | No content (DELETE) |
| 400 | Validation error (serializer) |
| 401 | Missing/invalid JWT |
| 403 | Authenticated but forbidden |
| 404 | Not found |
| 409 | Conflict (state transition, duplicate folio) |
| 422 | Business rule violation |
| 429 | Rate limit |
| 5xx | Server error → Sentry |

## Auth endpoints

```
POST   /api/token/             body: {username, password}     → {access, refresh}   (CustomTokenObtainPairView)
POST   /api/token/refresh/     body: {refresh}                → {access}
POST   /api/logout/            (JWT)                          → 205                 (blacklist refresh)
GET    /api/auth/user/         (JWT)                          → CurrentUserSerializer (usuario + rol + empresa)
```

> **No existe `/api/token/verify/`.** La verificación del token se hace en el cliente decodificando el JWT y comprobando expiración; ante `401` se refresca. No añadir el endpoint sin ADR.

## App routes — overview

| App | Base | Key resources |
|-----|------|---------------|
| `accounting` | `/api/accounting/` | `accounts/`, `entries/`, `fiscal-years/`, `budgets/`, `settings/` |
| `billing` | `/api/billing/` | `invoices/`, `note-workflows/` |
| `contacts` | `/api/contacts/` | root `contacts/`, `profit-distributions/` |
| `core` | `/api/core/` | `users/`, `groups/`, `company/`, `action-logs/`, `jobs/` + `auth/*`, `audit/`, `entity-prefixes/`, `entity-config/`, `preferences/`, `search/`, `server-time/`, `status/` |
| `finances` | `/api/finances/api/` | `balance-sheet/`, `trial-balance/`, `income-statement/`, `cash-flow/`, `analysis/`, `bi-analytics/`, `report-status/{task_id}/` (solo reportes GET) |
| `hr` | `/api/hr/` | `employees/`, `payrolls/`, `payroll-items/` (nested), `payroll-payments/`, `absences/`, `advances/`, `afps/`, `concepts/`, `global-settings/` |
| `inventory` | `/api/inventory/` | `products/`, `categories/`, `warehouses/`, `moves/`, `uoms/`, `uom-categories/`, `attributes/`, `attribute-values/`, `pricing-rules/`, `subscriptions/`, `documents/`, `counts/` |
| `production` | `/api/production/` | `orders/`, `boms/` |
| `purchasing` | `/api/purchasing/` | `orders/`, `receipts/`, `returns/` |
| `sales` | `/api/sales/` | `orders/`, `deliveries/`, `returns/`, `pos-drafts/`, `settings/`, `pricing/`, `credit_history/` |

> **Nota:** `pos-drafts/` expone `session_local_id` (N° temporal secuencial 1,2,3… por sesión POS) y `wizard_state.phaseId` (fase actual del checkout: `cart`|`customer`|`dte`|`manufacturing`|`delivery`|`payment`) en listado, detalle y endpoint `/sync/`. Único por sesión; se reinicia al cerrar. `total_discount_amount` (descuento global, ≥ 0; ausente = 0) se recibe al crear y guardar y se devuelve en listado y detalle; cada ítem puede llevar `discount_percentage` y `discount_amount` (ADR-0260).
| `tax` | `/api/tax/` | `periods/`, `accounting-periods/`, `declarations/`, `payments/` |
| `treasury` | `/api/treasury/` | `accounts/`, `movements/`, `payments/` (= movements), `statements/`, `statement-lines/`, `banks/`, `payment-methods/`, `checks/`, `loans/`, `loan-installments/`, `credit-lines/`, `card-statements/`, `pos-terminals/`, `terminal-settlements/`, `terminal-providers/`, `terminal-devices/`, `pos-sessions/`, `dashboard/`, `reconciliation-settings/` |
| `workflow` | `/api/workflow/` | `tasks/`, `notifications/`, `assignment-rules/`, `notification-rules/`, `settings/` |

> **Prefijos de ruta:** los routers registran el **sustantivo real** de cada app (`orders/`, `entries/`, `moves/`, `periods/`, `statements/`, `declarations/`), no nombres largos estilo `journal-entries/`. El frontend mapea a su propia URL de navegación (que puede diferir, p.ej. `/inventory/stock-moves` en el navegador vs `/api/inventory/moves/` en la API).

## Example — SaleOrder resource

```
GET    /api/sales/orders/                list, paginated (ordering: id, number, date, customer__name, total — enviar con desempate `,id`, ADR-0087)
GET    /api/sales/orders/analytics/      cifras sobre TODA la lista filtrada (mismos filtros y búsqueda que la lista; `granularity`=day|month|year); claves crudas + buckets de período (fecha ISO del primer día), etiquetas y colores en el cliente (ADR-0087 lote 2b)
POST   /api/sales/orders/                create
GET    /api/sales/orders/{id}/           detail
PATCH  /api/sales/orders/{id}/           partial update
DELETE /api/sales/orders/{id}/           transactional doc — annul via status=CANCELLED, not hard-delete (deletion-policy.md)
GET    /api/sales/orders/{id}/cancel_impact/   preview impacto de cancelación
POST   /api/sales/orders/{id}/confirm/         confirmar
POST   /api/sales/orders/{id}/cancel/          cancelar (solo DRAFT)
POST   /api/sales/orders/{id}/dispatch/        despacho parcial/total
POST   /api/sales/orders/{id}/partial_dispatch/
POST   /api/sales/orders/{id}/annul/           anular (requiere idempotency_key)
POST   /api/sales/orders/{id}/write_off/       castigo
POST   /api/sales/orders/{id}/register_merchandise_return/   devolución mercadería
GET    /api/sales/orders/{id}/deliveries/      entregas vinculadas
GET    /api/sales/orders/filter-suggestions/   sugerencias de filtro (server-side)
GET    /api/sales/credit_history/              historial crediticio (top-level)
GET    /api/sales/pricing/effective-sale-price/?product_id=&quantity=&uom_id=   precio que cobraría el motor (ADR-0163)
```

`effective-sale-price` responde `{price, price_gross, price_net, source, rule_id}` con `source` = `BASE` | `RULE` | `OPEN`. Con base `OPEN` los precios y `rule_id` son `null` (el precio lo pone quien vende; nunca 0). Un producto vendible sin base responde `409` con un mensaje; una unidad de otra categoría, `400`.

> **No existe `/transition/` genérico** para órdenes de venta. Las transiciones son acciones explícitas (`confirm`, `cancel`, `dispatch`, `annul`, …). El único ViewSet con `transition` es `production` (work orders).

Request schema (create) — mirrored by frontend Zod `SaleOrderCreateSchema`:

```json
{
  "customer_id": "number (id)",
  "items": [
    {"product_id": "number", "quantity": "decimal>0", "unit_price": "decimal>=0"}
  ],
  "delivery_date": "YYYY-MM-DD",
  "notes": "string?"
}
```

Response schema (detail):

```json
{
  "id": "number",
  "number": "int (business identifier — rendered as OV-{number} via ENTITY_REGISTRY)",
  "status": "DRAFT|CONFIRMED|PAYMENT_PENDING|INVOICED|PAID|CANCELLED",
  "customer": { "id": "number", "name": "string" },
  "items": [ /* line items with computed totals */ ],
  "total_net": "decimal",
  "total_tax": "decimal",
  "total": "decimal",
  "created_at": "ISO-8601",
  "updated_at": "ISO-8601"
}
```

Line fields de fabricación ([ADR-0204](../10-architecture/adr/0204-modo-de-cumplimiento-por-linea.md)):

```json
{
  "fulfillment_mode": "QUICK|WORKSHOP|STOCK|null — modo de la línea, congelado al confirmar; null si no es fabricable. STOCK (fase 3): sale de bodega y solo se fabrica el faltante",
  "allows_immediate_delivery": "boolean — permiso del producto (ADR-0204, fase 4), para resolver de nuevo un borrador en el cliente",
  "mfg_enable_prepress | mfg_enable_press | mfg_enable_postpress": "boolean — etapas por defecto del producto",
  "manufacturing_data": "object | null — fases, especificaciones y planificación capturadas al vender"
}
```

---

## accounting

Base: `/api/accounting/`

### rcv-imports/ (RCVImport, ADR-0222)

```
GET    /api/accounting/rcv-imports/{id}/documents/?outcome=   documentos de la importación, paginado
```

`outcome`: `CREATED` | `UPDATED` | `UNCHANGED` | `MISSING` (400 si es otro). Cada fila: `id` (el del documento), `display_id`, `dte_type`, `dte_type_label`, `folio`, `counterparty_name`, `total_amount`, `outcome`. Exige `view_rcvimport` y `view_rcvdocument`. Las importaciones anteriores a ADR-0222 no tienen filas.

Importaciones y documentos exponen `display_id` (`IRCV-{id}`, `RCV-{id}`). `updated_count` cuenta solo los documentos que cambiaron.

### rcv-documents/ (RCVDocument)

```
GET    /api/accounting/rcv-documents/?fiscal_match_status=   filtro por estado del grupo de cuadre (`FiscalMatchStatus`)
```

Resto del recurso: ver `accounting/rcv_views.py`. El cuadre ERP ↔ RCV vive en `/api/tax/fiscal-matches/` (sección tax).

### accounts/

```
GET    /api/accounting/accounts/          list
POST   /api/accounting/accounts/          create
GET    /api/accounting/accounts/{id}/     detail
PATCH  /api/accounting/accounts/{id}/     update
DELETE /api/accounting/accounts/{id}/     delete
```

Request schema (create/update):

```json
{
  "name": "string",
  "code": "string (optional — auto-generated from parent if blank)",
  "account_type": "asset|liability|equity|income|expense",
  "parent": "number (id) | null",
  "is_reconcilable": "boolean",
  "is_selectable": "boolean",
  "bs_category": "string | null",
  "cf_category": "string | null"
}
```

Response key fields:

```json
{
  "id": "number",
  "code": "string",
  "name": "string",
  "account_type": "string",
  "account_type_display": "string",
  "parent": "number | null",
  "is_reconcilable": "boolean",
  "is_selectable": "boolean",
  "balance": "decimal (read-only, computed)",
  "debit_total": "decimal",
  "credit_total": "decimal",
  "is_category": "boolean"
}
```

### entries/ (JournalEntry)

```
GET    /api/accounting/entries/               list (filtros vía JournalEntryFilterSet)
POST   /api/accounting/entries/               create (manual entries)
GET    /api/accounting/entries/{id}/          detail
PATCH  /api/accounting/entries/{id}/          update
```

`POST` (exige `Idempotency-Key`) y `PATCH` (solo borradores) aceptan `date`, `description`, `reference` e
`items[]` (`account`, `partner`, `label`, `debit`, `credit`). Cada línea: cuenta seleccionable, montos enteros
no negativos y un solo lado. El estado y el origen los fija el servidor; se publica con `post_entry`
([ADR-0186](../10-architecture/adr/0186-alta-manual-de-asientos-validada.md)).

Response key fields:

```json
{
  "id": "number",
  "display_id": "string (e.g. 'JE-000123')",
  "number": "string",
  "date": "YYYY-MM-DD",
  "description": "string",
  "reference": "string | null",
  "status": "draft|posted",
  "items": [
    { "id": "number", "account": "number", "account_code": "string", "account_name": "string",
      "partner": "number | null", "label": "string", "debit": "decimal", "credit": "decimal" }
  ],
  "source_document": "DocumentRef | null (ADR-0083 U6; document-relations.md)"
}
```

### fiscal-years/

```
GET    /api/accounting/fiscal-years/                       list
POST   /api/accounting/fiscal-years/<year>/close/          close fiscal year (año, no id)
GET    /api/accounting/fiscal-years/<year>/mappings/       snapshot de mapeos históricos
```

### budgets/ + settings/

```
GET    /api/accounting/budgets/          list
POST   /api/accounting/budgets/          create
GET    /api/accounting/budgets/{id}/     detail
PATCH  /api/accounting/budgets/{id}/     update
DELETE /api/accounting/budgets/{id}/     delete

GET    /api/accounting/budgets/{id}/versus/   comparativo vs real (action)

GET    /api/accounting/settings/          configuración contable (get/put/patch)
GET    /api/accounting/settings/current/   configuración vigente (autenticado)
PATCH  /api/accounting/settings/current/  actualización parcial (requiere accounting.change_accountingsettings)
```

`allowed_dte_types_emit` y `allowed_dte_types_receive` aceptan listas de `FACTURA`,
`FACTURA_EXENTA`, `BOLETA` y `BOLETA_EXENTA`. El backend valida los valores y aplica la lista
correspondiente al crear o confirmar DTE de venta/compra, incluso cuando la petición omite el
frontend (las DTE independientes se clasifican como emisión). Una lista histórica vacía (`[]`) se interpreta como los cuatro tipos habilitados; la UI
la presenta como tal y evita dejar el flujo sin tipos seleccionados. Los documentos especiales
(notas, `PURCHASE_INV` y comprobantes de pago) no pertenecen a estos dos selectores.

---

## billing

Base: `/api/billing/`

### invoices/

```
GET    /api/billing/invoices/                list, paginated (filtros vía InvoiceFilterSet)
POST   /api/billing/invoices/                create
GET    /api/billing/invoices/{id}/           detail
PATCH  /api/billing/invoices/{id}/           update (limited — use actions for status)
GET    /api/billing/invoices/{id}/cancel_impact/   preview impacto de cancelación
POST   /api/billing/invoices/check_folio/         valida folio disponible (detail=False)
POST   /api/billing/invoices/create_from_order/   crea factura desde una orden (detail=False)
POST   /api/billing/invoices/pos_checkout/        checkout POS (detail=False). `dte_type` es la clase de documento (BOLETA|BOLETA_EXENTA|FACTURA|FACTURA_EXENTA); la respuesta agrega `documents` (un pago mixto puede dar 48 + 39; ADR-0138 D3). Las boletas 39/41 y comprobantes 48 sin folio nacen `DRAFT` y se emiten en el cuadre con el folio RCV o el id TUU (ADR-0140). `pos_session_id` debe ser de una caja que el usuario abrió o a la que se unió, y la cuenta necesita `treasury.add_treasurymovement`; si no, **403** (ADR-0201; igual en `POST sales/orders/`)
POST   /api/billing/invoices/request_credit/      solicitud de crédito (detail=False)
POST   /api/billing/invoices/{id}/confirm/        confirma/marca POSTED
POST   /api/billing/invoices/{id}/annul/          anula (genera NOTA_CREDITO)
POST   /api/billing/invoices/{id}/cancel/         cancela
POST   /api/billing/invoices/{id}/process_logistics/   procesa logística
```

> **No existen** `complete/`, `issue/` ni un sub-recurso `credit-notes/`. Las notas de crédito se generan via la acción `annul` o el flujo de `note-workflows/`.

Request schema (create via `CreateInvoiceSerializer`):

```json
{
  "order_id": "number",
  "order_type": "sale|purchase",
  "dte_type": "FACTURA|BOLETA|PURCHASE_INV|NOTA_CREDITO|NOTA_DEBITO",
  "payment_method": "CASH|CREDIT|TRANSFER (default: CREDIT)",
  "supplier_invoice_number": "string (optional, for purchase)",
  "document_attachment": "file (optional)",
  "issue_date": "YYYY-MM-DD (optional)",
  "status": "DRAFT|POSTED (default: POSTED)"
}
```

Response key fields:

```json
{
  "id": "number",
  "dte_type": "string",
  "dte_type_display": "string",
  "number": "string | null",
  "date": "YYYY-MM-DD",
  "status": "DRAFT|POSTED|CANCELLED",
  "payment_method": "string",
  "total_net": "decimal",
  "total_tax": "decimal",
  "total": "decimal",
  "pending_amount": "decimal (computed)",
  "partner_name": "string (computed)",
  "partner_id": "number (computed)",
  "sale_order": "number | null",
  "purchase_order": "number | null",
  "lines": "array (computed from order or note lines)",
  "serialized_payments": "array of TreasuryMovement",
  "attachments": "array",
  "work_orders": "array (for NOTA_DEBITO only)"
}
```

Note: monetary amounts are plain `decimal`, NOT cents. The `_cents` convention in the SaleOrder example is legacy documentation — actual DB/serializer values are decimals (CLP integers stored without fraction).

### note-workflows/ (NotaWorkflow)

Flujo de notas de crédito/débito generadas desde una factura.

```
GET    /api/billing/note-workflows/          list
POST   /api/billing/note-workflows/          create
GET    /api/billing/note-workflows/{id}/     detail
PATCH  /api/billing/note-workflows/{id}/     update
```

---

## contacts

Base: `/api/contacts/`

### contacts/ (root resource)

```
GET    /api/contacts/                list, paginated
POST   /api/contacts/                create
GET    /api/contacts/{id}/           detail
PATCH  /api/contacts/{id}/           update
DELETE /api/contacts/{id}/           delete
```

Filter params: `?is_default_customer=true`, `?is_default_vendor=true`, `?is_partner=true`, `?search=name_or_rut`

Request schema (create/update — partial):

```json
{
  "name": "string",
  "tax_id": "string (RUT, e.g. '12345678-9')",
  "contact_name": "string | null",
  "email": "string | null",
  "phone": "string | null",
  "address": "string | null",
  "is_default_customer": "boolean",
  "is_default_vendor": "boolean",
  "credit_enabled": "boolean",
  "credit_limit": "decimal | null",
  "credit_days": "number | null",
  "is_partner": "boolean"
}
```

Response key fields (ContactSerializer — full):

```json
{
  "id": "number",
  "code": "string",
  "display_id": "string",
  "name": "string",
  "tax_id": "string",
  "contact_type": "PERSON|COMPANY (computed from tax_id)",
  "is_customer": "boolean (computed)",
  "is_supplier": "boolean (computed)",
  "credit_balance_used": "decimal",
  "credit_available": "decimal",
  "credit_risk_level": "string",
  "is_partner": "boolean",
  "partner_net_equity": "decimal (computed)"
}
```

List view uses `ContactListSerializer` (lighter subset of the same fields).

### profit-distributions/

```
GET    /api/contacts/profit-distributions/           list
POST   /api/contacts/profit-distributions/           create
GET    /api/contacts/profit-distributions/{id}/      detail
POST   /api/contacts/profit-distributions/{id}/approve/   action
POST   /api/contacts/profit-distributions/{id}/execute/   action
```

---

## inventory

Base: `/api/inventory/`

### products/

```
GET    /api/inventory/products/          list, paginated (filtros: active, category, product, supplier, uom; ordering: id, name, internal_code, code, category__name, product_type, annotated_current_stock, list_price_gross — enviar con desempate `,id`, ADR-0087)
POST   /api/inventory/products/          create (multipart/form-data for image)
GET    /api/inventory/products/{id}/     detail
PATCH  /api/inventory/products/{id}/     update
DELETE /api/inventory/products/{id}/     soft-delete (sets active=false)
POST   /api/inventory/products/{id}/generate_variants/   generate variants for an existing template
POST   /api/inventory/products/{id}/save-variants/       crea, corrige y restaura variantes desde una lista revisada (ADR-0239)
POST   /api/inventory/products/{id}/convert-to-variants/ convierte un producto existente en la primera variante de una plantilla nueva (requiere `Idempotency-Key`, ADR-0241)
POST   /api/inventory/products/{id}/bulk-clone-bom/      copia una LdM vigente a variantes activas (requiere `Idempotency-Key`)
GET    /api/inventory/products/?fields=a,b   solo los campos pedidos de la lista, siempre con `id`; los desconocidos se ignoran y sin `fields` van todos (ADR-0274)
GET    /api/inventory/products/analytics/    agregación servidor (ProductAnalyticsService)
GET    /api/inventory/products/by-code/?code=       producto o variante activa con ese código exacto (barras, SKU o interno), con la forma de la lista; `404` si ninguno (ADR-0221)
GET    /api/inventory/counts/{id}/                  conteo con sus líneas; cada línea trae `product_barcodes` para contar con lector (ADR-0221)
GET    /api/inventory/products/{id}/capabilities/   capacidades del producto (qué tabs de análisis aplican, ADR-0150)
GET    /api/inventory/products/{id}/pricing/        precio y margen: `today`, `kpis` (+`previous`), `series.points|by_rule`, `list_price_changes`, `rule_windows`, `effects` (antes/después, ventana 28 d, `reliable` ≥7 d y ≥5 un por lado); params `date_from`, `date_to`, `granularity`=day|week|month|year (ADR-0150)
GET    /api/inventory/products/{id}/sales/          ventas de volumen: `kpis` (unidades, ingreso neto, clientes distintos sin cliente genérico POS, devoluciones, última venta, `previous`), `series.points|previous_points` (período anterior alineado), `customers` (top 10, `top3_share_pct`), `channels`, `variants`, `uoms`; params `date_from`, `date_to`, `granularity`=day|week|month|year (ADR-0150)
GET    /api/inventory/products/{id}/costs/          costo por modo (`mode`=purchased|manufactured_stock|manufactured_on_demand|manufactured_no_bom|stock_only): `today` (ponderado, BOM hoy, última compra, stock valorado), `kpis` (`cost_change_pct`, `replacement_gap_pct`), `series` (ponderado, BOM teórica, compras, real por orden), `purchases`, `bom` (líneas e impulsores), `work_orders`; params `date_from`, `date_to`, `granularity`=day|week|month|year (ADR-0150)
GET    /api/inventory/products/{id}/procurement/    abastecimiento: `coverage` (solo con stock: `stock_now`, `daily_out`, `coverage_days`), `kpis` (unidades, gasto, órdenes, proveedores, última compra, devoluciones, `previous`), `series.points|previous_points`, `suppliers` (con `preferred`), `preferred_supplier`, `pending` (estado actual); params `date_from`, `date_to`, `granularity`=day|week|month|year (ADR-0150)
GET    /api/inventory/products/{id}/stock-analysis/ inventario: `today` (existencia, valor, comprometido, disponible), `rotation`, `series` (stock al cierre, entradas, salidas), `flows.outflows|inflows`, `adjustments` (merma, sobrante, revalorización), `loss_pct`, `warehouses`, `variants`; params `date_from`, `date_to`, `granularity`=day|week|month|year, `idle_days`=30|90|180 (ADR-0150)
GET    /api/inventory/products/{id}/production-analysis/ producción por rol: `made` (solo fabricados: `kpis` con órdenes, unidades, rectificación y `previous`; `series`; `materials` en cantidad; `orders`) e `input` (solo insumos: `kpis` de consumo, `series`, `by_product`, `used_in` como en `sourcing`); params `date_from`, `date_to`, `granularity`, `increase_pct`=5|10|20 (ADR-0150)
GET    /api/inventory/products/{id}/subscription-analysis/ suscripción: `today` (anualizado, mensual, activas, próximos 90 días desde hoy), `kpis` (pagado, pagos, `previous`), `series.points|previous_points`, `subscriptions` (con `last_payment`, `change_pct`, `differs_from_amount`), `payments`; params `date_from`, `date_to`, `granularity` (ADR-0150)
```

`save-variants/` request: `{ "variants": [{ "values": [31, 40], "name": "opcional" }, { "id": 12, "values": [32, 40] }] }`. Con `id` cambia esa variante, y la restaura si estaba archivada; sin `id` crea una, o restaura la archivada con esa combinación. `values` o `name` ausentes no cambian; `name` vacío o `null` vuelve al automático. Las que no vienen quedan igual. Es todo o nada. Respuesta: `{ "created": [ids], "updated": [ids], "restored": [ids] }`; un error responde `400` con la clave `variants.{i}.values|name|id`, o `variants` si es de la lista. Reglas: mismos atributos en todas las activas, un valor por atributo, sin combinaciones repetidas y hasta 200 variantes por producto, archivadas incluidas. Permisos `inventory.add_product` y `inventory.change_product`. En el alta, `new_variants` (`[{ values, name? }]`) las crea en la misma transacción.

`generate_variants/` request: `{ "selection": [{ "attribute": 12, "values": [31, 32] }] }`. Successful response: `{ "success": true, "created": 2, "skipped": 1, "skipped_archived": 1 }` (`skipped`: combinaciones que ya existen; `skipped_archived`: cuántas de ellas están archivadas y se deben restaurar); invalid selection returns `400` with an `error` message.

Request schema (create/update key fields — partial; see serializer for full schema):

```json
{
  "name": "string",
  "code": "string",
  "internal_code": "string | null",
  "category": "number (id)",
  "product_type": "STORABLE|MANUFACTURABLE|SERVICE",
  "uom": "number (id)",
  "sale_uom": "number (id) | null",
  "purchase_uom": "number (id) | null",
  "pricing": "object (opcional) — única vía de escritura del precio de venta (ADR-0163), ver abajo",
  "cost_price": "decimal",
  "track_inventory": "boolean",
  "can_be_sold": "boolean",
  "can_be_purchased": "boolean",
  "has_variants": "boolean",
  "barcodes": "[{ \"code\": \"string\", \"description\": \"string\" }] (opcional) — reemplaza la lista; si se omite no se toca (ADR-0221)",
  "has_bom": "boolean",
  "allows_immediate_delivery": "boolean — «Permite entrega inmediata» (ADR-0204); antes mfg_auto_finalize",
  "attribute_values": "array<number> (attribute value IDs)",
  "variant_display_name": "string | null (solo lectura) — nombre escrito a mano de una variante; null = automático (ADR-0238)",
  "variant_generation_selection": "array<{attribute: number, values: number[]}> (optional; only for initial template variant generation)",
  "boms": "created separately via /api/production/boms/ after the product exists"
}
```

Nombre de una variante ([ADR-0238](../10-architecture/adr/0238-nombre-y-datos-de-las-variantes.md)): `name` es el nombre completo, «Plantilla (Valor, Valor)». En `PUT`/`PATCH` de una variante es opcional: ausente no cambia nada y vacío o `null` vuelve al automático. En los demás productos sigue siendo obligatorio.

`convert-to-variants/` request: `{ "template_name": "opcional", "variants": [{ "values": [31], "name": "opcional" }, { "values": [32] }] }`. La primera fila es el producto; las demás se crean. Sin `id` en las filas; sin `template_name`, la plantilla toma el nombre del producto. Respuesta `201`: `{ "template": id, "variant": id, "created": [ids] }`. Los errores usan las claves de `save-variants/`, más `template_name`. Responde `400` si el producto está archivado, ya es una variante o ya usa variantes. Permisos `inventory.add_product` y `inventory.change_product`. Activar `has_variants` con `PATCH` en un producto existente responde `400`.

`bulk-clone-bom/` request: `{ "variant_ids": [31, 32], "source_variant": null, "replace": false }`. Sin `variant_ids`, todas las activas; sin `source_variant`, la LdM de la plantilla. Respuesta: `{ "created": [ids], "replaced": [ids], "skipped": [ids] }`. Sin `replace`, una variante con LdM vigente va a `skipped`; con `replace`, la suya queda no vigente y nunca se borra. Permiso `production.add_billofmaterials`, y además `production.change_billofmaterials` con `replace`. Responde `400` si el origen no tiene LdM vigente o si una variante no es fabricable, está archivada o es de otra plantilla.

Al listar las variantes de una plantilla (`?parent_template=`), cada fila trae `own_base` (`{ id, mode, gross }`, o `null` si hereda), además del precio que resulta. Todo el listado trae `has_active_bom`, `variant_display_name` y `parent_template` (id de su plantilla, o `null`).

Datos compartidos (`inventory/variant_sharing.py`): categoría, tipo, unidades, `can_be_purchased`, `track_inventory`, `allows_immediate_delivery` y `mfg_*` se editan en la plantilla y llegan a sus variantes al guardarla. En una variante, cambiarlos responde `400` y `category` es opcional. Responde `400` cambiar el tipo de una plantilla con variantes, o su unidad o control de inventario si una variante ya tiene movimientos.

Initial variant generation is part of the product create transaction: when `has_variants` is true and a selection is provided, all requested variants are created or the product creation is rolled back. Later variant generation uses `POST /api/inventory/products/{id}/generate_variants/`. Price rules and BOMs remain separate, optional resources created after the product has an ID.

Response key fields:

```json
{
  "id": "number",
  "code": "string",
  "internal_code": "string | null",
  "name": "string",
  "product_type": "string",
  "uom": "number",
  "uom_name": "string",
  "category_name": "string",
  "current_stock": "float (computed)",
  "qty_available": "float (computed, stock - reserved)",
  "qty_reserved": "float (computed)",
  "list_price_gross": "decimal (with IVA) | null — precio de lista de la BASE efectiva; null si OPEN o sin base",
  "list_price_net": "decimal (net, derivado) | null",
  "price_mode": "FIXED|OPEN|SURCHARGE|INHERIT | null — modo efectivo (OPEN si la plantilla es OPEN)",
  "pricing": "object (solo detalle) — misma forma que la escritura + inherited_adjustments",
  "has_bom": "boolean",
  "allows_immediate_delivery": "boolean — «Permite entrega inmediata» (ADR-0204); antes mfg_auto_finalize",
  "has_variants": "boolean",
  "variants": "array (ProductSimpleSerializer)",
  "boms": "array (BOM with lines)"
}
```

Precio de venta ([ADR-0163](../10-architecture/adr/0163-precio-de-venta-como-reglas.md)): `Product` no tiene columnas de precio (`sale_price*`, `is_dynamic_pricing`, `price_inheritance_mode`, `price_surcharge*` y `ProductUoMPrice` se eliminaron). Todo precio es una `PricingRule`: una base (`layer=BASE`) y ajustes (`layer=ADJUSTMENT`). Se escribe con `pricing`, dentro de la transacción del producto:

```json
{
  "pricing": {
    "base": { "id": "number | null", "mode": "FIXED|OPEN (producto) · INHERIT|FIXED|SURCHARGE (variante)", "gross": "decimal con IVA; en SURCHARGE es el recargo; se ignora en OPEN/INHERIT" },
    "adjustments": [ { "id": "number | null", "name": "…", "uom": "id", "operator": "GE|GT|LE|LT|EQ|BT", "min_quantity": "…", "max_quantity": "…", "rule_type": "FIXED|PACKAGE_FIXED|DISCOUNT_PERCENTAGE", "fixed_price_gross": "…", "discount_percentage": "…", "start_date": "…", "end_date": "…", "priority": "…", "active": "boolean", "variants": "[ids] | null" } ]
  }
}
```

- Sin `pricing` las reglas no cambian (un PATCH de stock no las toca). Es un upsert por diferencia: el ajuste que no viene se **desactiva**, nunca se borra.
- Errores `400` con ruta: `pricing.base.gross`, `pricing.adjustments.2.min_quantity`, `variant_updates.1.pricing.base.surcharge`. Invariantes: un vendible (no suscripción) necesita base propia o de su plantilla; con base `OPEN` no hay ajustes activos; `SURCHARGE` solo en variantes; base `FIXED` > 0; ajustes de la misma unidad con tramos idénticos, igual prioridad y vigencia → 400.
- `adjustments[i].variants` ([ADR-0248](../10-architecture/adr/0248-reglas-de-precio-para-algunas-variantes.md)): `null` vale para todas las variantes que heredan; con ids, solo para esas, también si tienen precio propio, y le gana a una regla general sin sumar el recargo. Ausente no cambia nada. `400` si viene vacía o con una variante de otro producto.
- `variant_updates[i]` acepta `id` y, opcionales, `name` (vacío: automático), `code`, `barcodes`, `pricing`, `can_be_sold`, `receiving_warehouse` y `preferred_supplier` (id o `null`; la bodega debe estar activa al cambiarla); una clave ausente no cambia nada y las demás se ignoran. Se guarda todo o nada con la plantilla. Dos variantes pueden intercambiar SKU o códigos en la misma operación. Una variante ajena o repetida responde `400`.
- El bruto manda (ADR-0151): el neto de la regla se deriva con `accounting/vat.py`.

Lectura: el listado anota `list_price_gross`/`list_price_net`/`price_mode` en SQL (sin N+1). El detalle agrega `pricing` con `base` (`{id, mode, gross, net}`; una variante sin base propia devuelve `mode: "INHERIT"` con `id`/`gross` nulos), `adjustments` propios (activos e inactivos) e `inherited_adjustments` (de la categoría y, si la variante hereda, de la plantilla; con `scope`). `min_variant_price_gross` es el mínimo de los precios de lista de las variantes (omite OPEN y sin base); `min_variant_price` es su neto derivado.

### warehouses/

```
GET    /api/inventory/warehouses/       list
POST   /api/inventory/warehouses/       create
PATCH  /api/inventory/warehouses/{id}/  update
```

Lectura (anotaciones, no editables): `stocked_product_count` cuenta productos distintos con `stocks.quantity > 0` y `stock_units` suma las existencias de la bodega (0 si no tiene filas de stock).

### moves/ (StockMove)

Ruta real del router: `/api/inventory/moves/` (`StockMoveViewSet`, basename `stockmove`).
Nota: `/inventory/stock-moves/` en el frontend es solo la ruta de navegación de detalle (redirige a la lista con `?selected=`).

```
GET    /api/inventory/moves/              list, paginated (filtros vía StockMoveFilter)
GET    /api/inventory/moves/{id}/         detail
GET    /api/inventory/moves/analytics/    analytics — agregación servidor para el panel (ADR-0058)
```

List filters (`GET /api/inventory/moves/`):

| Param | Type | Description |
|-------|------|-------------|
| `product_id` | int | Filtrar por producto |
| `product_name` | string | Filtro `icontains` por nombre de producto |
| `source_location_id` | int | Filtrar por ubicación origen |
| `destination_location_id` | int | Filtrar por ubicación destino |
| `date_from` / `date_to` | `YYYY-MM-DD` | Rango de fechas |
| `direction` | `IN\|OUT\|TRANSFER\|ADJUSTMENT\|OTHER` | Tipo de movimiento (clasificación derivada de ubicaciones) |

Response key fields:

```json
{
  "id": "number",
  "reference_code": "string (e.g. 'MOV-000042')",
  "product": "number",
  "product_name": "string",
  "quantity": "decimal (siempre positivo; la dirección se expone en `direction`)",
  "direction": "IN | OUT | TRANSFER | ADJUSTMENT | OTHER — clasificado por tipos de ubicación",
  "uom_name": "string",
  "warehouse": "number",
  "warehouse_name": "string",
  "move_type_display": "string",
  "date": "YYYY-MM-DD",
  "payment_status": "UNPAID | PARTIAL | PAID (ADR-0084, derived)"
}
```

Analytics query params (todos opcionales):

| Param | Type | Description |
|-------|------|-------------|
| `granularity` | `day\|month\|year` (default `month`) | Truncamiento del período para series/agrupaciones |
| `months` | int (default `12`) | Ventana retroactiva (ignorado si viene `date_from`) |
| `product_id` | int | Filtrar por producto |
| `product_name` | string | Filtro `icontains` por nombre de producto |
| `source_location_id` | int | Filtrar por ubicación origen |
| `destination_location_id` | int | Filtrar por ubicación destino |
| `date_from` / `date_to` | `YYYY-MM-DD` | Rango de fechas (override de `months`) |

Analytics response shape (`StockMoveAnalyticsService.get_consolidated`):

```json
{
  "flow_trend": [ { "period": "YYYY-MM-DD", "count": "int", "entradas": "decimal", "salidas": "decimal", "ajustes": "decimal", "transferencias": "decimal" } ],
  "value_trend": [ { "period": "YYYY-MM-DD", "entrada": "decimal", "salida": "decimal", "ajuste": "decimal", "transferencia": "decimal", "total": "decimal" } ],
  "direction_distribution": [ { "id": "IN|OUT|TRANSFER|ADJUSTMENT|OTHER", "label": "string", "count": "int", "quantity": "decimal", "amount": "decimal" } ],
  "top_products": [ { "product_id": "number", "product_name": "string", "quantity": "decimal", "amount": "decimal" } ],
  "category_distribution": [ { "id": "string", "value": "float" } ],
  "location_distribution": [ { "id": "string", "value": "int", "in": "int", "out": "int" } ],
  "summary": { "total_movements": "int", "total_in_qty": "decimal", "total_out_qty": "decimal", "total_adjustment_qty": "decimal", "total_value": "decimal" }
}
```

Dirección del movimiento (clasificada en DB, prioridad TRANSFER > ADJUSTMENT > IN > OUT > OTHER): ver ADR-0058.

### Otros recursos de master data

```
GET/POST/PATCH/DELETE   /api/inventory/categories/        categorías de producto
  · lectura: product_count = productos activos asignados directamente (no suma descendientes)
GET/POST/PATCH/DELETE   /api/inventory/uoms/              unidades de medida
GET/POST/PATCH/DELETE   /api/inventory/uom-categories/    categorías de UoM
GET/POST/PATCH/DELETE   /api/inventory/attributes/        atributos (color, talla, …)
GET/POST/PATCH/DELETE   /api/inventory/attribute-values/  valores de atributo
GET/POST/PATCH          /api/inventory/pricing-rules/     reglas de precio (ajustes). `layer`=BASE|ADJUSTMENT y `base_mode`=FIXED|OPEN|SURCHARGE se leen; la BASE no se crea ni edita aquí (400): se edita con `Product.pricing`. DELETE → 405: se desactiva con `active=false`
GET/POST/PATCH          /api/inventory/subscriptions/     contratos recurrentes (ADR-0215): `product` (un servicio comprable), `supplier`, `amount` neto por período, `is_variable_amount`, `recurrence_period`, `payment_day_type`/`payment_day`/`payment_interval_days`, `start_date`, `end_date` (nulo: indefinido), `renewal_notice_days`, `default_invoice_type`; lectura: `next_period_date` (próximo período sin OC), `status` ACTIVE|PAUSED|CANCELLED|EXPIRED. PATCH no cambia `product` ni `start_date`. DELETE → 405: se cancela. Filtros: `status`, `supplier`, `product`, `upcoming_days`, `date_from`/`date_to`
POST                    /api/inventory/subscriptions/{id}/pause/ · resume/   resume salta los períodos pausados
POST                    /api/inventory/subscriptions/{id}/cancel/   {at_period_end?: bool} — true: vigente hasta el día anterior a su próximo período
GET                     /api/inventory/subscriptions/{id}/history/  OC del contrato (`period` por OC), historial de precios y notas
GET/POST/PATCH/DELETE   /api/inventory/documents/         documentos de inventario (InventoryDocument)
GET/POST/PATCH/DELETE   /api/inventory/counts/            conteos (InventoryCount); un conteo nuevo empieza sin líneas
POST                    /api/inventory/counts/{id}/add_line/       {product} — almacenable activo con control de inventario
POST                    /api/inventory/counts/{id}/add_storables/  añade todos los almacenables que faltan
POST                    /api/inventory/counts/{id}/remove_line/    {line_id}
POST                    /api/inventory/counts/{id}/save_lines/     {lines: [{line_id, counted_qty}]}
POST                    /api/inventory/counts/{id}/apply/          genera el ajuste; 400 si no hay líneas
```

---

## purchasing

Base: `/api/purchasing/`

### orders/ (PurchaseOrder)

Una plantilla (`has_variants`) no se compra: como `product` de una línea responde `400` y pide una variante (ADR-0240).

```
GET    /api/purchasing/orders/                list, paginated (filtros vía PurchaseOrderFilterSet; `search` sin duplicados; `ordering`=number|date|supplier__name|receipt_date|total con desempate `,id`)
GET    /api/purchasing/orders/analytics/      cifras del panel sobre TODA la lista filtrada (mismos filtros y búsqueda que la lista; `granularity`=day|month|year); formas de pago con etiqueta del modelo, buckets ISO del primer día del período (ADR-0087 lote 2c)
POST   /api/purchasing/orders/                create
GET    /api/purchasing/orders/{id}/           detail
PATCH  /api/purchasing/orders/{id}/           update
GET    /api/purchasing/orders/{id}/cancel_impact/   preview impacto de cancelación
POST   /api/purchasing/orders/{id}/confirm/          action — confirmar
POST   /api/purchasing/orders/{id}/receive/          action — registrar recepción
POST   /api/purchasing/orders/{id}/cancel/           action — cancelar
POST   /api/purchasing/orders/{id}/annul/            action — anular
```

Request schema (create/update via `WritePurchaseOrderSerializer`):

```json
{
  "supplier": "number (contact id)",
  "warehouse": "number",
  "work_order": "number | null",
  "notes": "string | null",
  "supplier_reference": "string | null",
  "payment_method": "string | null",
  "lines": [
    { "product": "number", "quantity": "decimal", "uom": "number", "unit_cost": "decimal (2 dp, ADR-0254)", "tax_rate": "decimal" }
  ]
}
```

Response key fields (`PurchaseOrderSerializer`):

```json
{
  "id": "number",
  "number": "string",
  "display_id": "string (e.g. 'OC-000042')",
  "supplier": "number",
  "supplier_name": "string",
  "warehouse_name": "string",
  "date": "YYYY-MM-DD",
  "status": "string",
  "total_net": "decimal",
  "total_tax": "decimal",
  "total": "decimal",
  "total_paid": "decimal (computed)",
  "pending_amount": "decimal (computed)",
  "is_invoiced": "boolean (computed)",
  "lines": "array (PurchaseLineSerializer)",
  "invoices": "array {id, display_id, number, dte_type, dte_type_display, status, total}",
  "notes": "array (same shape as invoices)",
  "receipts": "array {id, display_id, status, date, is_service}"
}
```

### receipts/ + returns/

```
GET    /api/purchasing/receipts/          list
POST   /api/purchasing/receipts/          create (genera StockMove IN)
GET    /api/purchasing/receipts/{id}/     detail

GET    /api/purchasing/returns/           list
POST   /api/purchasing/returns/           create
GET    /api/purchasing/returns/{id}/      detail
POST   /api/purchasing/returns/{id}/annul/   action
```

---

## treasury

Base: `/api/treasury/`

### accounts/ (TreasuryAccount)

```
GET    /api/treasury/accounts/          list (filtros vía TreasuryAccountFilterSet)
POST   /api/treasury/accounts/          create
GET    /api/treasury/accounts/{id}/     detail
PATCH  /api/treasury/accounts/{id}/     update
```

Response key fields:

```json
{
  "id": "number",
  "name": "string",
  "code": "string",
  "account_type": "BANK|CASH|CARD|OTHER",
  "account": "number (linked accounting account id)",
  "account_name": "string",
  "bank": "number | null",
  "current_balance": "decimal (read-only, computed)",
  "allows_cash": "boolean",
  "allows_card": "boolean",
  "allows_transfer": "boolean",
  "payment_methods": "array (PaymentMethodSerializer)"
}
```

### movements/ (TreasuryMovement / payments)

```
GET    /api/treasury/movements/          list, paginated
POST   /api/treasury/movements/          create payment or cash movement
GET    /api/treasury/movements/{id}/     detail
PATCH  /api/treasury/movements/{id}/     update (limited)
DELETE /api/treasury/movements/{id}/     delete
GET    /api/treasury/movements/analytics/  analytics — agregación servidor para el panel (ADR-0058)
POST   /api/treasury/movements/{id}/cancel/   action — cancelar
GET    /api/treasury/movements/{id}/cancel_impact/
POST   /api/treasury/movements/{id}/annul/    action — anular (reverso)
```

> `/api/treasury/payments/` registra el **mismo** `TreasuryMovementViewSet` (basename `treasury-payment`) — es un alias de router, no un ViewSet distinto. **No existe `/movements/{id}/reconcile/`**: la conciliación vive en los statements (ver abajo).

Filter params: `?is_reconciled=true|false`, `?movement_type=INBOUND|OUTBOUND|TRANSFER`, `?payment_method=<id>`, `?contact=<id>`, `?bank=<id>`, `?treasury_account=<id>`, `?date=YYYY-MM-DD`, `?date_from=YYYY-MM-DD`, `?date_to=YYYY-MM-DD`, `?amount_min=<num>`, `?amount_max=<num>`, `?direction=IN|OUT`, `?search=<text>`

Analytics params: `?granularity=day|month|year` (default `month`), `?months=12` (default), `?treasury_account=<id>`, `?bank=<id>`, `?movement_type=INBOUND|OUTBOUND|TRANSFER|ADJUSTMENT|CREDIT_LINE_DRAW|CREDIT_LINE_REPAY`, `?payment_method=CASH|CARD|TRANSFER|...`, `?amount_min=<num>`, `?amount_max=<num>`, `?date_from=YYYY-MM-DD`, `?date_to=YYYY-MM-DD`. Los movimientos `CANCELLED` siempre se excluyen. Direcciones: `CREDIT_LINE_DRAW`→Egresos, `CREDIT_LINE_REPAY`→Ingresos.

Analytics response shape:

```json
{
  "flow_trend": [{ "period": "YYYY-MM", "count": "int", "ingresos": "decimal", "egresos": "decimal", "ajustes": "decimal", "transferencias": "decimal" }],
  "direction_distribution": [{ "id": "IN|OUT|TRANSFER|ADJUSTMENT", "label": "string", "count": "int", "amount": "decimal" }],
  "account_distribution": [{ "id": "number|null", "account_name": "string", "count": "int", "in": "decimal", "out": "decimal" }],
  "payment_method_distribution": [{ "id": "string", "label": "string", "count": "int", "amount": "decimal" }],
  "type_distribution": [{ "id": "string", "label": "string", "count": "int", "amount": "decimal" }],
  "summary": { "total_movements": "int", "ingresos_count": "int", "egresos_count": "int", "ingresos_amount": "decimal", "egresos_amount": "decimal", "ajustes_amount": "decimal", "transfer_amount": "decimal", "net_flow": "decimal" }
}
```

Response key fields (`TreasuryMovementSerializer`):

```json
{
  "id": "number",
  "display_id": "string (e.g. 'PAY-000123')",
  "amount": "decimal",
  "date": "YYYY-MM-DD",
  "payment_method": "string",
  "movement_type": "INBOUND|OUTBOUND|TRANSFER",
  "status": "POSTED|PENDING|RECONCILED (computed)",
  "account": "number (treasury account id)",
  "account_name": "string",
  "partner_name": "string (computed)",
  "invoice": "number | null",
  "sale_order": "number | null",
  "purchase_order": "number | null",
  "is_reconciled": "boolean",
  "is_pending_registration": "boolean"
}
```

### statements/ (BankStatement) + statement-lines/

```
GET    /api/treasury/statements/                    list
POST   /api/treasury/statements/                    import (multipart) — ver import-csv-xlsx.md
GET    /api/treasury/statements/{id}/               detail (includes lines)
GET    /api/treasury/statements/formats/            formatos de import disponibles
POST   /api/treasury/statements/{id}/auto_match/    conciliación automática (async)
GET    /api/treasury/statements/{id}/auto_match_status/
POST   /api/treasury/statements/{id}/confirm/       confirmar conciliación
POST   /api/treasury/statements/{id}/unmatch/       desconciliar
GET    /api/treasury/statements/{id}/suggested_difference/
GET    /api/treasury/statements/{id}/match/         match manual (statement line)

GET    /api/treasury/statement-lines/               líneas de estado de cuenta
GET    /api/treasury/statement-lines/{id}/          detail
```

La conciliación se opera sobre `statement-lines` (métodos `match` / `unmatch` en el workbench) y las acciones `confirm` / `auto_match` del statement.

### loans/ (BankLoan) — F2.11

Crédito bancario (CLP o UF). `liability_account` debe ser de tipo
`CREDIT_CARD` (única `LIABILITY` en taxonomía vigente, ADR-0031).

```
GET    /api/treasury/loans/                       list (filtros: status, currency, lender, amortization_system)
POST   /api/treasury/loans/                       create (DRAFT)
GET    /api/treasury/loans/{id}/                  detail
PATCH  /api/treasury/loans/{id}/                  update (campos editables)
DELETE /api/treasury/loans/{id}/                  delete (solo DRAFT)
POST   /api/treasury/loans/{id}/disburse/         action — genera tabla + INBOUND al banco + ACTIVE (idempotente)
POST   /api/treasury/loans/{id}/prepay/           action — pago total anticipado (payload: payment_account, date?, interest_expense_account?, insurance_expense_account?)
POST   /api/treasury/loans/{id}/refinance/        action — marca REFINANCED + cancela pendientes (payload: notes?)
GET    /api/treasury/loans/{id}/schedule/         preview de tabla sin persistir (solo si no hay tabla ya)
GET    /api/treasury/loans/{id}/amortization_table/  tabla persistida con cuotas
```

Display IDs: `CRE-{id}` para el crédito, `CUO-{id}` para cada cuota.

### loan-installments/ (LoanInstallment) — F2.11

Solo lectura + pago. La creación de cuotas es interna (`generate_schedule`).

```
GET    /api/treasury/loan-installments/           list (filtros: status, loan)
GET    /api/treasury/loan-installments/{id}/      detail
POST   /api/treasury/loan-installments/{id}/pay/  action — paga la cuota (payload: payment_account, date?, interest_expense_account?, insurance_expense_account?)
```

Si el crédito es UF, `pay` convierte usando
`IndicatorValue.get_value('UF', pay_date)` y persiste el valor en
`uf_value_used`.

### card-statements/ (CreditCardStatement) — F3.5

Estado de cuenta mensual de la tarjeta de crédito propia. `card_account`
debe ser de tipo `CREDIT_CARD` (LIABILITY, ADR-0031).

```
GET    /api/treasury/card-statements/                    list (filtros: status, card_account, period_year, period_month)
POST   /api/treasury/card-statements/                    create (OPEN)
GET    /api/treasury/card-statements/{id}/               detail
PATCH  /api/treasury/card-statements/{id}/               update (campos editables)
DELETE /api/treasury/card-statements/{id}/               delete
POST   /api/treasury/card-statements/{id}/pay/           action — pagar (payload: payment_account, date?)
POST   /api/treasury/card-statements/{id}/apply-charges/ action — imputar interés/comisiones (payload: interest_expense_account?, fees_expense_account?)
POST   /api/treasury/card-statements/{id}/cancel/        action — anular (payload: notes?)
GET    /api/treasury/card-statements/analytics/          analytics de tarjeta (CardAnalyticsService)
```

Display ID: `EST-{id}`. El pago crea una TRANSFER banco→tarjeta (ADR-0034).

### Otros recursos de tesorería

```
GET/POST/PATCH/DELETE   /api/treasury/banks/                    bancos
GET/POST/PATCH/DELETE   /api/treasury/payment-methods/          métodos de pago
GET/POST/PATCH/DELETE   /api/treasury/checks/                   cheques (CheckService: receive/issue)
POST                    /api/treasury/checks/{id}/clear/        cobro definitivo. En un cheque propio registra la transferencia banco → «Cheques Girados» (ADR-0265); 400 si le falta una de las dos cuentas
GET/POST/PATCH/DELETE   /api/treasury/credit-lines/             líneas de crédito (ADR-0049/0050)
GET/POST/PATCH/DELETE   /api/treasury/pos-terminals/            terminales POS
GET                     /api/treasury/terminal-settlements/     abonos de terminal (ADR-0224); filtros `provider`, `status`, `source`, `date_from`, `date_to`. El detalle agrega `payouts` (pagos de venta), `payment_method`, `journal_entry`, `movement` y quién confirmó/anuló
POST                    /api/treasury/terminal-settlements/{id}/confirm/   {payment_method?}: borrador completo → asiento (banco + puente de comisión contra CxC del terminal) y movimiento de ingreso. Exige `treasury.confirm_terminalsettlement`; sin método usa la cuenta de depósito del proveedor
POST                    /api/treasury/terminal-settlements/{id}/cancel/    {reason}: confirmado (motivo obligatorio) o manual en borrador. Anula movimiento y revierte asiento; suelta los pagos. Exige `treasury.cancel_terminalsettlement`
POST                    /api/treasury/terminal-settlements/manual/         {provider, settlement_date, sales[], commission_amount?, notes?} → 201, borrador `MANUAL`. Exige `treasury.add_terminalsettlement`
GET                     /api/treasury/terminal-settlements/unsettled-sales/   ventas con tarjeta completadas sin abono vigente; `provider` obligatorio, `date_from`, `date_to`; paginado como `terminal-sales/`
POST                    /api/treasury/terminal-settlements/{id}/reopen/    {reason}: confirmado → borrador. Revierte asiento y movimiento; un automático se recalcula. 400 si su ingreso está conciliado o tiene ajustes contabilizados. Exige `treasury.reopen_terminalsettlement`. Listado y detalle de abonos traen `open_adjustments`; el detalle, `movement_reconciled`
GET                     /api/treasury/terminal-settlements/invoice-preview/   `provider`, `year`, `month` → {count, commission, commission_net, commission_vat}: abonos confirmados sin factura cuyo depósito cae en el mes
POST                    /api/treasury/terminal-settlements/invoice/        multipart {provider, year, month, fiscal_match_id, document_attachment?} → 201 {invoice_id, number, settlements, commission, difference}. `fiscal_match_id` es el grupo de cuadre de una factura afecta (33) de compra del RCV, sin factura del ERP y del RUT del proveedor: folio, fecha, neto e IVA salen de ella y el grupo queda vinculado a la factura creada (400 si no cumple). Registra el DTE mensual de comisiones (el DTE manda) y cancela la puente por lo descontado; `difference` = total del DTE − comisiones descontadas, queda como saldo con el proveedor. Exige `billing.add_invoice`. Listado y detalle de abonos traen `supplier_invoice` y `supplier_invoice_number`; un abono facturado no se reabre ni se anula (400)
GET                     /api/treasury/terminal-settlement-adjustments/     mesa de ajustes (ADR-0224 fase 3); filtros `provider`, `status`, `kind`, `settlement`
POST                    /api/treasury/terminal-settlement-adjustments/{id}/resolve/   {applied_settlement, amount?, notes?}: venta anulada descontada por TUU en ese abono confirmado → asiento (Debe CxC terminal / Haber banco) y egreso del banco con `transaction_number` = ID TUU. Exige `treasury.resolve_terminalsettlementadjustment`
POST                    /api/treasury/terminal-settlement-adjustments/{id}/dismiss/   {notes}: cierra sin contabilidad. Mismo permiso
GET/POST/PATCH/DELETE   /api/treasury/terminal-providers/       proveedores de terminal (lectura: `has_api_key`, `masked_key`, `used_this_month`, ADR-0199)
DELETE                  /api/treasury/terminal-providers/{id}/api-key/   quita la API key (exige `change_paymentterminalprovider`; el tipo no cambia, ADR-0198)
GET/POST/PATCH/DELETE   /api/treasury/terminal-devices/         dispositivos de terminal
GET                     /api/treasury/pos-sessions/             sesiones POS (campo `my_mode`: SINGLE|MULTI del dispositivo que consulta y `opener_mode`: el de quien abrió, ambos de solo lectura; `open_session` acepta `mode`; `terminal_details` es `{id, name, code, location, is_active, payment_terminal_device, payment_terminal_device_name}` y el listado no lleva `cash_movements`, ADR-0196). Listado, detalle, `summary`, `overview`, `activity` y `operators` exigen `treasury.view_possession` o `treasury.add_treasurymovement`; `current` y `justify_options` solo autenticación (ADR-0191)
POST                    /api/treasury/pos-sessions/open_session/           abre la caja. Abrir, unirse, mover efectivo e identificar/liberar operador exigen `treasury.add_treasurymovement`; no hay escritura genérica (ADR-0189)
POST                    /api/treasury/pos-sessions/{id}/join_session/       el dispositivo se une y hereda el modo de quien abrió; sin cuerpo (ADR-0195)
GET                     /api/treasury/pos-sessions/current/                  sesión abierta propia
POST                    /api/treasury/pos-sessions/{id}/close_session/      cierra con arqueo {actual_cash, expected_cash_seen?, …}. Solo quien abrió o un superusuario (403); 409 `pos_expected_cash_changed` si el esperado cambió (ADR-0126)
GET                     /api/treasury/pos-sessions/{id}/operators/          operadores elegibles para `?purpose=` (ADR-0125, ADR-0193)
POST                    /api/treasury/pos-sessions/{id}/identify_operator/  emite el pase {operator_id, tab_key, purpose, target_type?, target_id?}
POST                    /api/treasury/pos-sessions/{id}/release_operator/   termina el pase vivo de la pestaña
GET                     /api/sales/orders/{id}/tracking/                    seguimiento POS de la orden
GET/POST/PATCH/DELETE   /api/treasury/reconciliation-settings/  settings de conciliación
GET                     /api/treasury/dashboard/                dashboard agregado
```

**Cierre en `MULTI` (ADR-0193).** La regla de quién cierra se evalúa contra el operador del pase `SESSION_CLOSE`; para ese propósito quien abrió la sesión es elegible aunque no cree ventas.

**Operador de caja multiusuario (ADR-0125).** En dispositivos `MULTI` (modo del dispositivo, no de la sesión) los endpoints de creación/guardado/bloqueo de borradores (`pos-drafts/`), checkout POS (`POST sales/orders/` con `draft_id`), `register_manual_movement`, `close_session`, `withdraw` (retiro de socio, propósito propio) y las modificaciones hechas desde el panel de ventas exigen el header `X-POS-Operator-Pass` (token devuelto por `identify_operator`). Las modificaciones de documentos además envían `X-POS-Document-Context: <id de sesión>`. En `MULTI`, `pos-drafts/` create/update exigen `session_key` y el checkout exige `draft_id`. Sin pase vigente, del propósito correcto, de la sesión y pestaña: **403** con el código en `error.details.code = "pos_operator_required"` y `error.details.purpose` (`DRAFT` | `CASH_MOVEMENT` | `SESSION_CLOSE` | `PARTNER_WITHDRAWAL` | `DOCUMENT_EDIT`); el cuerpo no lleva el código en la raíz.

---

## production

Base: `/api/production/`

### orders/ (WorkOrder)

```
GET    /api/production/orders/                  list, paginated
POST   /api/production/orders/                  create
GET    /api/production/orders/{id}/             detail
PATCH  /api/production/orders/{id}/             update
DELETE /api/production/orders/{id}/             delete
POST   /api/production/orders/create_manual/    create manual (detail=False)
POST   /api/production/orders/{id}/transition/  action — transición de etapa (body: to_stage, comment?)
POST   /api/production/orders/{id}/advance/     no existe — usar transition
POST   /api/production/orders/{id}/annul/       action — anular
GET    /api/production/orders/{id}/annul_impact/   qué afecta anular: `blocked_reason` (null si se puede), `purchase_orders_affected`, `open_tasks_count`
POST   /api/production/orders/{id}/rectify/     action — rectificar
POST   /api/production/orders/{id}/duplicate/   action — duplicar
PATCH  /api/production/orders/{id}/update_section/   action — actualizar sección
POST   /api/production/orders/{id}/restart/     action — reiniciar
POST   /api/production/orders/{id}/add_material/     action — agregar material
POST   /api/production/orders/{id}/update_material/  action — actualizar material
POST   /api/production/orders/{id}/remove_material/  action — quitar material
POST   /api/production/orders/bulk_transition/  action — transición masiva (detail=False)
GET    /api/production/orders/{id}/comments/    hilo de comentarios (GET/POST)
GET    /api/production/orders/metrics/          métricas agregadas (detail=False)
```

Filter params: `?status=DRAFT|IN_PROGRESS|DONE`, `?product=<id>`, `?search=<text>`, `?active=true|false`

Response key fields (`WorkOrderSerializer` — partial; see serializer for full schema):

```json
{
  "id": "number",
  "number": "string",
  "display_id": "string (e.g. 'OT-000042')",
  "status": "string",
  "product_name": "string",
  "product_info": "object (read-only)",
  "sale_order": "number | null",
  "sale_order_number": "string | null",
  "sale_customer_name": "string (computed)",
  "quantity": "decimal",
  "warehouse": "number",
  "materials": "array (WorkOrderMaterialSerializer)",
  "consumptions": "array (ProductionConsumptionSerializer)",
  "stage_history": "array",
  "attachments": "array",
  "requires_prepress": "boolean (computed)",
  "requires_press": "boolean (computed)",
  "requires_postpress": "boolean (computed)"
}
```

### boms/ (Bill of Materials)

```
GET    /api/production/boms/           list (`product_id`; `parent_id` = la plantilla y sus variantes; `active`)
POST   /api/production/boms/           create
GET    /api/production/boms/{id}/      detail
PATCH  /api/production/boms/{id}/      update
DELETE /api/production/boms/{id}/      delete
```

Cada línea (`lines[]`) admite `substitutes[]`, los materiales equivalentes del componente primario (ADR-0237). La escritura de `lines` reemplaza todas las líneas y sus sustitutos.

```json
{
  "component": "number (primario)",
  "quantity": "decimal",
  "uom": "number",
  "substitutes": [
    { "component": "number", "priority": "integer ≥ 1 (menor se usa antes)", "quantity_factor": "decimal > 0 (multiplica la cantidad de la línea)" }
  ]
}
```

Un componente aparece una sola vez en toda la LdM (primario o sustituto); un sustituto no puede ser el primario de su línea; las líneas tercerizadas no admiten sustitutos; la unidad de la línea debe ser compatible con el sustituto. En la lectura, cada sustituto incluye `component_code`, `component_name`, `component_cost`, `component_uom` y `component_stock` (disponible: físico menos reservado, en la unidad base del componente).

Una plantilla (`has_variants`) no es material: como `component` de una línea de LdM, como sustituto o como material de una OT (`initial_materials`, `add_material/`) responde `400` y pide una variante (ADR-0240). El producto de la LdM sí puede ser una plantilla.

`manufacturable_quantity` (productos y líneas de venta) suma el stock disponible del primario y de cada sustituto: por línea, `Σ stock_i / (cantidad × quantity_factor_i)` en la unidad de cada material; el mínimo entre líneas, con `floor` al final y multiplicado por el rendimiento. Un sustituto cuya unidad no convierte se descarta sin invalidar la línea.

`POST /production/orders/{id}/change_material/` (permiso `change_workorder`; cuerpo `{"material_id", "component_id"}`) cambia el material de una fila de LdM de la OT por otro de la misma línea (el primario o un equivalente de la LdM vigente; se encuentra por `primary_component`, no por FK). La cantidad planificada sigue el factor del nuevo material, se recalcula `standard_unit_cost`, el `unit_cost_snapshot` pasa al costo del nuevo componente y queda una entrada en el historial. La reserva se mueve sola: se lee de las filas. Rechaza OT cerradas, materiales con OC viva, filas manuales o sin equivalentes y componentes ajenos a la línea. Responde con la OT.

`GET /production/orders/{id}/material-options/` (permiso `view_workorder`) devuelve, por id de material con equivalentes, la lista `{component_id, component_name, is_current, is_primary, quantity, uom_name, available}`; `available` es el stock de la bodega de la OT sin lo retenido por otras OT abiertas, en la unidad del material.

Reparto entre equivalentes (ADR-0237, #833): al crear la OT, si ningún material cubre solo la línea, esta se reparte por prioridad (primario primero) en una fila por material usado, todas con el mismo `bom_line_group`; la última fila toma el resto para que la suma cuadre. Si ni la suma alcanza, el primario conserva todo y el faltante se ve como antes. `update_volume` vuelve a repartir los grupos con varias filas en lugar de escalar cada una, y `change_material` rechaza un material que ya tiene fila en el grupo.

`POST /production/orders/{id}/add-group-material/` (permiso `change_workorder`; cuerpo `{"material_id", "component_id"}`) solo en la etapa de rectificación: agrega al grupo de `material_id` una fila del primario o de un equivalente con planificado 0 (la cantidad real se declara luego con la rectificación). Rechaza otra etapa, componentes ajenos a la línea y materiales que ya tienen fila. Responde con la OT.

`POST /inventory/products/validate-cart/` (permiso `inventory.view_product`) valida el stock del carrito completo del POS. Cuerpo: `{"items": [{"product_id", "quantity", "uom_id", "with_price"?}], "draft_id"?}` en el orden del carrito. Respuesta: `{"valid", "consumption": {"<material_id>": qty}, "shortages": [{"component_id", "component_name", "required_qty", "available_qty"}], "unsellable": [{"product_id", "reason"}], "prices": [...]}`. `prices` ([ADR-0274](../10-architecture/adr/0274-pos-responde-al-instante.md)) trae una fila por ítem con `with_price: true`: `{"line", "price", "price_gross", "price_net", "source", "rule_id"}`, con los valores de `effective-sale-price`, o `{"line", "error"}` si no tiene precio base; `line` es la posición en `items`. `draft_id` es el borrador de este mismo carrito: lo que guarda no cuenta como reserva. `unsellable` lista los productos apagados para venta, archivados o que son plantilla; con alguno, `valid` es `false`, y crear la venta con ellos responde `400` (misma regla, `inventory/sellable.py`). El POS lo vuelve a consultar antes de pedir el cobro. Suma el consumo de todos los ítems; por línea de LdM consume del primario y luego de cada equivalente por prioridad mientras alcance el stock, y lo que ningún material cubre queda en el primario como faltante. Disponible = en mano menos reservas (la cifra de `manufacturable_quantity`). El POS lo consulta al agregar o cambiar un ítem y usa su propio cálculo (`stock-calculator.ts`) solo como respaldo sin red y para los límites instantáneos; `inventory/tests/fixtures/cart_validation_parity.json` fija los casos que ambos resuelven igual.

---

## hr

Base: `/api/hr/`

### employees/

```
GET    /api/hr/employees/          list, paginated
POST   /api/hr/employees/          create
GET    /api/hr/employees/{id}/     detail
PATCH  /api/hr/employees/{id}/     update
```

Request schema (create/update key fields):

```json
{
  "contact": "number (contact id — person)",
  "position": "string",
  "department": "string | null",
  "start_date": "YYYY-MM-DD",
  "status": "ACTIVE|INACTIVE|ON_LEAVE",
  "contract_type": "string",
  "base_salary": "decimal",
  "afp": "number (id)",
  "salud_type": "FONASA|ISAPRE",
  "jornada_type": "string",
  "jornada_hours": "number",
  "gratificacion": "boolean",
  "concept_amounts": [{ "concept": "number", "amount": "decimal" }]
}
```

Response key fields:

```json
{
  "id": "number",
  "code": "string",
  "display_id": "string",
  "contact_detail": { "id": "number", "name": "string", "tax_id": "string" },
  "position": "string",
  "status": "string",
  "status_display": "string",
  "base_salary": "decimal",
  "afp_detail": "object",
  "concept_amounts": "array"
}
```

### payrolls/

```
GET    /api/hr/payrolls/                    list, paginated
POST   /api/hr/payrolls/                    create (llama initialize_after_create interno)
GET    /api/hr/payrolls/{id}/               detail
PATCH  /api/hr/payrolls/{id}/               update
DELETE /api/hr/payrolls/{id}/               delete

# Actions
POST   /api/hr/payrolls/{id}/post_payroll/  Contabiliza (crea JournalEntry)
POST   /api/hr/payrolls/{id}/recalculate/   Recalcula haberes/descuentos/totales
POST   /api/hr/payrolls/{id}/pay_previred/  Registra pago Previred → 201 PayrollPaymentSerializer
POST   /api/hr/payrolls/{id}/pay_salary/    Registra pago salario → 201 PayrollPaymentSerializer
POST   /api/hr/payrolls/create_draft_payrolls/  Async (Celery): crea borradores del mes
POST   /api/hr/payrolls/generate_proforma/      Genera preview sin guardar (body: employee, year, month)
```

Filter params: `?employee=<id>`, `?period_year=<YYYY>`, `?period_month=<1-12>`, `?status=DRAFT|CONFIRMED|PAID`, `?search=<name>`

Response key fields (detail — `PayrollDetailSerializer`):

```json
{
  "id": "number",
  "number": "string",
  "display_id": "string",
  "employee": "number",
  "employee_detail": "object (EmployeeSerializer)",
  "period_year": "number",
  "period_month": "number",
  "period_label": "string",
  "status": "DRAFT|CONFIRMED|PAID",
  "status_display": "string",
  "base_salary": "decimal",
  "agreed_days": "number",
  "absent_days": "number",
  "worked_days": "number",
  "total_haberes": "decimal (computed)",
  "total_descuentos": "decimal (computed)",
  "net_salary": "decimal (computed)",
  "journal_entry": "number | null",
  "previred_journal_entry": "number | null",
  "items": "array (PayrollItemSerializer)",
  "advances": "array (SalaryAdvanceSerializer)"
}
```

### payroll-items/ (Nested)

Router anidado bajo payroll: `/api/hr/payrolls/{payroll_pk}/items/`. Filtrar por `?payroll=id`.

```json
{
  "id": "number",
  "payroll": "number",
  "concept": "number",
  "concept_detail": "object",
  "description": "string",
  "amount": "decimal",
  "is_previred": "boolean (read_only)"
}
```

### payroll-payments/ (PayrollPayment)

Filtros: `?payroll=id`, `?payment_type=SALARIO|PREVIRED`

```json
{
  "id": "number",
  "payroll": "number",
  "payment_type": "SALARIO|PREVIRED",
  "amount": "decimal",
  "date": "YYYY-MM-DD",
  "notes": "string",
  "journal_entry": "number | null"
}
```

### Otros recursos de RRHH

```
GET/POST/PATCH/DELETE   /api/hr/absences/          ausencias
GET/POST/PATCH/DELETE   /api/hr/advances/          anticipos
GET/POST/PATCH/DELETE   /api/hr/afps/              AFP
GET/POST/PATCH/DELETE   /api/hr/concepts/          conceptos de remuneración
GET/PATCH               /api/hr/global-settings/   settings globales
```

---

## tax

Base: `/api/tax/`

### periods/ (TaxPeriod)

```
GET    /api/tax/periods/          list
GET    /api/tax/periods/{id}/     detail
POST   /api/tax/periods/{id}/close/   action — close period
```

Response key fields:

```json
{
  "id": "number",
  "year": "number",
  "month": "number",
  "month_display": "string",
  "status": "OPEN|CLOSED",
  "declaration_summary": {
    "id": "number",
    "vat_to_pay": "decimal",
    "total_paid": "decimal",
    "is_fully_paid": "boolean",
    "folio_number": "string | null"
  }
}
```

### accounting-periods/

```
GET    /api/tax/accounting-periods/          list
GET    /api/tax/accounting-periods/{id}/     detail
POST   /api/tax/accounting-periods/{id}/close/   action
```

### declarations/ (F29Declaration)

```
GET    /api/tax/declarations/           list
GET    /api/tax/declarations/{id}/      detail
POST   /api/tax/declarations/{id}/pay/  action — register F29 payment
```

Key computed fields: `net_taxed_sales`, `net_taxed_purchases`, `vat_debit`, `vat_credit`, `total_amount_due`, `vat_to_pay`.

### payments/ (F29Payment)

```
GET    /api/tax/payments/          list
GET    /api/tax/payments/{id}/     detail
```

### fiscal-matches/ (cuadre por grupo; reemplaza `/api/tax/reconciliation/`)

Lectura exige `tax.view_taxperiod`; toda acción, `tax.change_taxperiod`. Cada grupo une el documento ERP, sus ventas TUU y sus registros del SII. El motor (`tax.tasks.run_fiscal_match`) corre cada 10 min; no hay recálculos por mes. Nunca modifica documentos `POSTED`.

```
GET    /api/tax/fiscal-matches/                          lista paginada (filtros: direction, status repetible o con comas, incluye `ATTENTION`)
GET    /api/tax/fiscal-matches/counts/                   conteos por estado con los mismos filtros, más `last_run_at` y `start_date` (`fiscal_match_start_date` o null)
GET    /api/tax/fiscal-matches/{id}/                     ficha del grupo; incluye `tuu_expected_amount` (cobros del documento que deben pasar por TUU; null = ninguno)
GET    /api/tax/fiscal-matches/{id}/search/              candidatos con puntaje para una columna de la ficha (`part`, `q`, `ordering`)
POST   /api/tax/fiscal-matches/{id}/apply/               guarda de una vez los cambios de la ficha, todo o nada (Idempotency-Key)
POST   /api/tax/fiscal-matches/{id}/release/             devuelve un huérfano al cruce automático (Idempotency-Key)
POST   /api/tax/fiscal-matches/{id}/retry-issue/         reintenta la emisión del borrador (Idempotency-Key)
GET    /api/tax/fiscal-matches/{id}/draft-suggestions/   borradores de compra del mismo RUT y tipo con total parecido (≤ 2 %)
GET    /api/tax/fiscal-matches/{id}/purchase-orders/     OC elegibles para crear borrador
POST   /api/tax/fiscal-matches/{id}/confirm-draft/       asigna folio del RCV y emite el borrador (Idempotency-Key)
POST   /api/tax/fiscal-matches/{id}/create-draft/        crea borrador desde una OC unido al grupo (Idempotency-Key)
```

`search/`: query `part` (`erp`|`tuu`|`rcv`, obligatorio), `q` (≤ 40 caracteres: folio, nombre, RUT o monto) y `ordering` (`score` por defecto | `recent`). Paginado fijo de 20. Sin `q` solo mira los últimos 62 días; los registros propios de un huérfano (sus ventas TUU y RCV) se listan siempre, sin ventana. Cada ítem: `{id, kind, label, counterparty, date, amount, score, warnings: [{code, label, blocking}]}` más, según la parte: `datetime` (TUU), `compatible_movements` y `carried_rcv: [{id, folio}]` (TUU frente a un grupo con documento: cobros que puede respaldar y registros del SII que viajarían con la venta) y `payments_by_sale: {sale_id: [movimiento]}` (ERP frente a un huérfano con ventas: cobros libres asignables a cada venta). Cada movimiento de `compatible_movements` / `payments_by_sale` es `{id, amount, created_at, method, same_amount}`: se listan todos los cobros libres del documento cuyo medio calza con la venta, los de su monto (`same_amount: true`) primero; elegir uno de otro monto se acepta con advertencia (Ruling K). `score` (0–100) solo ordena; las `warnings` con `blocking: true` son reglas que `apply/` rechazará (`TYPE_INCOMPATIBLE`, `OTHER_DIRECTION`, `NOT_COMPLETED`, `SECOND_RCV`, y `NO_FREE_PAYMENT` «Sin pago libre compatible» cuando la venta no tiene ningún cobro libre que respaldar; este último es solo de la búsqueda); las no bloqueantes (`OTHER_AMOUNT`, `OTHER_DAY`, `OTHER_RUT`) solo avisan. Universos y reglas: ADR-0141 D13.

`apply/`: cuerpo `{changes: [{op: "link"|"unlink", part: "erp"|"tuu"|"rcv", id, movement?, payments?}]}` con 1 a 50 cambios. `movement` es el cobro de un `link tuu`; `payments` (`{sale_id: movement_id}`) asigna cobros a las ventas propias del huérfano en un `link erp`. Se aplican primero los `unlink`, luego `link erp`, TUU y RCV. Responde **200** con el detalle del grupo resultante (puede ser otro id), **400** si un cambio rompe una regla del cuadre y **409** si el motor está corriendo. El 400 usa el sobre estándar de `ERPGraficoError`: `{error: {message, code, details: {change_index}, timestamp}}` (sin `status_code`), con `code` ∈ `TYPE_INCOMPATIBLE`, `OTHER_DIRECTION`, `PAYMENT_TAKEN`, `SECOND_DOCUMENT`, `SECOND_RCV`, `NOT_COMPLETED`, `MOVED`, `PAYMENT_REQUIRED`, `NOT_ALLOWED`, `OTHER_DOCUMENT_PAYMENT`, `GONE`, `NOT_FOUND`, `IGNORED_PAYMENT`, `RCV_HAS_SALES`, `DUPLICATE_CHANGE`. Todo el guardado se revierte. Un cuerpo o query mal formado (validación del serializer: `part` desconocida, más de 50 cambios, campos de tipo erróneo) no es una regla del cuadre: responde 400 por la vía DRF del manejador común, `{error: {message, code: "API_ERROR", details, status_code: 400}}`, sin `change_index`. Las acciones sueltas (`release/`, `confirm-draft/`...) devuelven el mismo `error.code`, sin `change_index`. Los endpoints `link/`, `unlink/` y `candidates/` se retiraron.

El resumen mensual (`summary/`) y los pendientes de folio (`pending-issue/`) se retiraron (ADR-0141 D10).

`fiscal_mismatches` (`{count, by_status}` con `DIFF`, `AMBIGUOUS`, `MISSING_ERP`, `MISSING_EXTERNAL` del `fiscal_period`) también viaja en `status_check` y en la respuesta de calculate del F29. Solo informa, no bloquea.

`/api/treasury/terminal-sync-settings/` (`TerminalSyncSettings`, ADR-0140 D6): `interval_value` (entero) e `interval_unit` (`MINUTES` | `HOURS` | `DAYS`). `MINUTES` exige `interval_value` ≥ 5 (400 si no). `run_hour` solo aplica con `DAYS`. Los intervalos `MINUTES`/`HOURS` sincronizan [ayer, hoy] y retroceden, con tope en `lookback_days`, si hay ventas con tarjeta sin ID de abono o si la última sincronización programada completa quedó más atrás; `DAYS` usa `lookback_days`.

`TerminalSale`: `payment_type` es el tipo con que el proveedor cobra comisión (reporte general de TUU; una tarjeta internacional de crédito o prepago llega como `DEBIT`) y `card_type` el tipo según la tarjeta (reporte de sucursal). `commission_amount` incluye IVA; `commission_net` y `commission_vat` lo desglosan con `AccountingSettings.default_vat_rate` (ADR-0224).

`TerminalSettlement` (`/api/treasury/terminal-settlements/`): `gross_amount` (suma de los montos de las conciliaciones de TUU, que son brutos), `commission_amount` (con IVA), `commission_net`, `commission_vat`, `net_amount` (bruto − comisión = lo depositado), `is_complete` (falso si a alguna venta le falta comisión), `has_installments`, `status` (`DRAFT` | `CONFIRMED` | `CANCELLED`), `source` (`AUTO` | `MANUAL`).

`TerminalSale` (treasury) y `RCVDocument` (accounting) exponen solo `fiscal_match` (`{id, status, status_display}` o null); el filtro de lista es `fiscal_match_status`.

---

## workflow

Base: `/api/workflow/`

### tasks/

```
GET    /api/workflow/tasks/          list, paginated (filtros: status, priority, task_type, assigned_to, category)
GET    /api/workflow/tasks/{id}/     detail
PATCH  /api/workflow/tasks/{id}/     update
POST   /api/workflow/tasks/{id}/complete/   action — completar
POST   /api/workflow/tasks/{id}/reject/     action — rechazar
```

Tasks are created by business workflows, not the generic API. Assignment, task type,
category, and status are server-owned and cannot be set with `PATCH`; tasks and decision
history cannot be deleted. Decision actions enforce assignment and approval-policy checks
and append a `TaskEvent`.
`complete/` returns `status`, `approvals_received`, and `approvals_required`; when the
threshold is not met, the task remains `PENDING`. `reject/` accepts optional `notes`.
Only `PENDING` and `IN_PROGRESS` tasks accept decisions. A task with multiple required
approvals must be assigned to a group; each group member can approve once per cycle.

Decision response examples:

```json
{"status":"pending","approvals_received":1,"approvals_required":2}
{"status":"completed","approvals_received":2,"approvals_required":2}
{"status":"rejected","approvals_received":0,"approvals_required":1}
```

Response key fields:

```json
{
  "id": "number",
  "title": "string",
  "status": "PENDING|IN_PROGRESS|COMPLETED|REJECTED|CANCELLED",
  "assigned_to": "number | null",
  "assigned_group": "number | null",
  "assigned_to_data": "object {id, username, first_name, last_name} | null (ADR-0117)",
  "assigned_group_name": "string | null",
  "due_date": "YYYY-MM-DD | null",
  "priority": "string",
  "created_by": "number",
  "created_at": "ISO-8601",
  "completed_at": "ISO-8601 | null",
  "target": "{label, id, display_id?, reference?} | null — registro que abre la tarea; solo en la lista (ADR-0262)"
}
```

### notifications/

```
GET    /api/workflow/notifications/         list (own notifications)
POST   /api/workflow/notifications/{id}/mark_read/   action — marcar leída
```

`target` (`{label, id, display_id?, reference?} | null`) es el registro que abre el aviso (ADR-0168). `display_id` es su
código visible (`OCS-4`) y `reference`, con qué reconocerlo (el proveedor); `reference` es `null` sin permiso para
ver ese tipo de registro. Llegan en la lista y en el aviso en vivo, y faltan si el registro ya no existe (ADR-0262).

### Otros recursos de workflow

```
GET/POST/PATCH/DELETE   /api/workflow/assignment-rules/    reglas de asignación
GET                     /api/workflow/tasks/can-approve/?task_type=…   `{can_approve}` de quien pregunta (sin permiso extra)
GET/POST/PATCH/DELETE   /api/workflow/notification-rules/  reglas de notificación
GET/PUT/PATCH           /api/workflow/settings/            settings
GET/POST/PATCH/DELETE   /api/workflow/approval-policies/   políticas de aprobación
```

For `assignment-rules` and `notification-rules`, `assigned_group` is a numeric group
primary key and the read response includes `assigned_group_data` or `assigned_group_name`.
`approval-policies.document_type` is a canonical Django label (`app_label.model`), such as
`production.workorder`; legacy aliases are accepted on writes and normalized.

---

## finances

Base: `/api/finances/api/` — **nota el doble prefijo**: `config/urls.py` incluye `finances.urls` bajo `api/finances/`, y `finances/urls.py` registra a su vez las rutas bajo `api/`. La URL completa es `/api/finances/api/<reporte>/`.

Esta app expone únicamente reportes (sin CRUD). Todos los endpoints son `GET` (excepto por el parámetro `is_async` que lanza un proceso de fondo).

### Reportes disponibles

```
GET /api/finances/api/balance-sheet/     Balance general
GET /api/finances/api/trial-balance/     Balance de comprobación
GET /api/finances/api/income-statement/  Estado de resultados
GET /api/finances/api/cash-flow/         Flujo de caja
GET /api/finances/api/analysis/          Análisis financiero (ratios)
GET /api/finances/api/bi-analytics/      BI Analytics
GET /api/finances/api/report-status/{task_id}/  Polling de reportes async
```

**Query params comunes (todos los reportes):**
- `start_date` (YYYY-MM-DD): Fecha de inicio
- `end_date` o `date` (YYYY-MM-DD): Fecha de fin
- `comp_start_date` / `comp_end_date`: Fechas para columna de comparación
- `is_async=true`: Dispara ejecución en Celery y devuelve `{ "task_id": "...", "status": "PENDING" }`
- `fiscal_year_id` (int): ID del año fiscal para usar mapeos históricos (snapshot tomado al cierre). Si el año no está cerrado o no tiene snapshot, cae a mapeos vivos.

**Comportamiento Sync:**
Devuelve el JSON del reporte directamente. Los reportes se cachean 90 segundos vía `core.cache.cache_report`. No usan serializers DRF, devuelven el diccionario construido por `FinanceService`.

Response shape (balance-sheet / income-statement / cash-flow):
Árbol jerárquico de nodos (consumido por `FinancialStatementTable`, `features/finance`).

```json
{
  "data": [
    { 
      "id": "number", 
      "code": "string", 
      "name": "string", 
      "balance": "decimal",
      "comp_balance": "decimal | null", 
      "children": [...] 
    }
  ]
}
```

---

## core

Base: `/api/core/` — usuarios, grupos, empresa, configuración y endpoints de soporte.

```
GET    /api/core/users/           list
POST   /api/core/users/           create
GET    /api/core/users/{id}/      detail
PATCH  /api/core/users/{id}/      update

GET    /api/core/groups/          list (permission groups)

# Empresa y configuración
GET/PUT/PATCH   /api/core/company/              settings de la empresa
GET/PATCH       /api/core/preferences/          preferencias del usuario actual

# Auditoría y jobs
GET    /api/core/action-logs/     log de acciones; exige `core.view_actionlog` (ADR-0197)
GET    /api/core/audit/global/    auditoría global; exige `core.view_actionlog`
GET    /api/core/jobs/            background jobs (Celery) + estado

# Soporte (consultados por el frontend en bootstrap)
GET    /api/core/entity-prefixes/   prefijos de display id por entidad
GET    /api/core/entity-config/     configuración de entidades (getEntityConfig)
GET    /api/core/search/            Universal Search
GET    /api/core/server-time/       hora del servidor (useServerDate): `datetime` es el instante; `date`, `year`, `month` y `day`, el día en Chile; incluye `debug_clock` (reloj alterado activo) y `debug_tools` (herramientas de depuración disponibles)
GET|POST|DELETE /api/core/debug/clock/   reloj de depuración (ADR-0139 D4, ADR-0192): ver, fijar (body: `datetime` local `AAAA-MM-DDTHH:MM`) y restablecer; superusuario, 404 si `DEBUG_CLOCK_ENABLED` no está activo o si el usuario autenticado no es superusuario
GET    /api/core/status/            estado del sistema

# Auth propio
GET    /api/core/auth/me/               usuario actual
GET    /api/core/auth/my-profile/       perfil del usuario
POST   /api/core/auth/change-password/  cambio de password
```

> `/api/auth/user/` (top-level, `config/urls.py`) y `/api/core/auth/me/` exponen el mismo usuario actual — `/api/auth/user/` es el punto de entrada del bootstrap de sesión.

---

## Money format

- All monetary amounts: plain **decimal strings** (e.g. `"150000"` for CLP 150.000).
- CLP has no decimal fraction in practice so values are whole numbers, but the field type is `DecimalField`, not integer.
- `DecimalField(max_digits=14, decimal_places=0)` for CLP amounts.
- Currency: CLP implicit. Multi-currency = ADR required.

## ID format

- Primary keys: integer auto-increment PK (ver ADR-0016 — no se migró a UUID).
- Display IDs: `{PREFIJO}-{id}` generados desde `core/api/entity_prefixes` (ej. `OV-`, `OC-`, `JE-`, `PAY-`, `MOV-`, `OT-`, `CRE-`, `CUO-`, `EST-`). Ver [entity-identity.md](./entity-identity.md).

## Date/time

Regla G47, [ADR-0272](../10-architecture/adr/0272-fechas-civiles-e-instantes.md).

- **Fecha civil** (documento, vencimiento): `YYYY-MM-DD`, sin zona. Es el día en Chile.
- **Instante** (`created_at`, `*_at`): ISO-8601 con desfase explícito. DRF entrega el de Chile (`-03:00` o `-04:00`) y otras respuestas `+00:00`: son equivalentes. No se corta el texto para obtener el día.
- **Día de un instante y «hoy»:** los de `America/Santiago`. Backend: `timezone.localdate()`. Frontend: `@/lib/business-date`.
- **Fecha que el usuario no elige:** no se envía; la pone el servidor.
- Nunca datetimes naive (sin timezone). `datetime.utcnow()` prohibido — usar `django.utils.timezone.now()`.
- Manda el reloj del servidor: `useServerDate` para fechas por defecto de formularios; `businessNow()` y `businessToday()` ya lo siguen.
- Frontend: prohibido `new Date("YYYY-MM-DD")`. Parsear date-only con `new Date(y, m-1, d)` o utility `parseDateOnly`.

## Versioning

Current: implicit v1 via URL path. Breaking change → `/api/v2/[app]/`, parallel period ≥1 release. ADR required.

### PaymentOrchestrator — CHECK integration (F4.4)

When `PaymentMethod.method_type == 'CHECK'`, the orchestrator branches to `CheckService`
instead of creating a generic `TreasuryMovement`.

**Orchestrator params (CHECK-specific, optional):**

| Param | Type | Description |
|-------|------|-------------|
| `check_bank_id` | int \| None | Banco del cheque. Si None, se resuelve del settlement account. |
| `check_number` | str \| None | Número del cheque. Si checkbook_id se provee, se auto-genera. |
| `check_issue_date` | date \| None | Fecha de emisión. Default: hoy. |
| `check_due_date` | date \| None | Fecha de vencimiento. Default: hoy. |
| `checkbook_id` | int \| None | ID de la chequera para auto-folio. |

**Behavior:**
- `INBOUND` → `CheckService.receive()` → Check `IN_PORTFOLIO`
- `OUTBOUND` → `CheckService.issue()` → Check `ISSUED`
- Return: `Check` instance (not `TreasuryMovement`)

**Purchase checkout** accepts `payment_method_id` + same check params.

**Sale checkout** passes check params through orchestrator.

## Rate limits

Definidos en `REST_FRAMEWORK.DEFAULT_THROTTLE_RATES` (`config/settings.py`), aplicados via `AnonRateThrottle` + `UserRateThrottle`:

| Scope | Limit |
|-------|-------|
| `anon` | 30 req/min |
| `user` | 300 req/min |
| `heavy_report` | 10 req/min (endpoints de reportes pesados) |
| `search` | 60 req/min (Universal Search) |

Los endpoints de acciones de negocio (confirm/annul/disburse) no tienen throttle extra declarado; heredan el scope `user`. Si un endpoint necesita un límite menor, definir un scope dedicado en settings (y documentarlo aquí).

## Idempotency

Los endpoints de escritura de alto riesgo aceptan `Idempotency-Key` (header) — ver [idempotency.md](./idempotency.md) para la lista completa de scopes y el contrato.

## OpenAPI

**No configurado.** `drf-spectacular` no está instalado ni hay `/api/schema/` / `/api/docs/`. La documentación canónica es este contrato. Si se introduce OpenAPI, requiere ADR.

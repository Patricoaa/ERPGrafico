# Tipos de producto por atributo y contratos recurrentes (#611) — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Pasar de cinco tipos de producto a tres (Bien, Fabricable, Servicio), decidir el
comportamiento por atributo y no por tipo, y convertir `Subscription` en un contrato que genera una OC
por período.

**Architecture:** Primero se cambia *cómo se pregunta* (predicado único por atributo), sin tocar datos;
después se construye el contrato al lado del modelo actual; al final se migran los datos y se retiran
los dos tipos sobrantes. Cada fase deja `master` funcionando.

**Tech Stack:** Django 5 + DRF, Celery beat, PostgreSQL · Next.js 16, TanStack Query, Zod,
react-hook-form, entity-view.

**ADR:** [ADR-0215](../../10-architecture/adr/0215-tipos-de-producto-por-atributo-y-contrato-recurrente.md) (Proposed).
**Issue:** #611 (evaluación en el comentario del 2026-12-13).

## Decisiones (D1–D6 aceptadas con la recomendación el 2026-12-13)

| # | Decisión | Recomendación | Alternativa |
|---|---|---|---|
| D1 | Código del tipo «Bien» | Conservar `STORABLE` y cambiar solo la etiqueta | Renombrar a `GOODS` (toca enum, tipos TS, demo y tests; sin beneficio funcional) |
| D2 | ¿Marca `is_recurring` en el producto? | No. `recurring` se deriva de tener un contrato activo | Marca como en Odoo, para filtrar el selector de contratos |
| D3 | Documento que genera cada período | OC (mantiene hub, recepción y pago tal como hoy) | Factura de compra directa, como ERPNext (salta OC y recepción) |
| D4 | Recepción del servicio del período | Automática al confirmar la OC, con fecha = inicio del período | Manual, como hoy |
| D5 | Monto variable (luz, agua) | OC en borrador por período con monto 0; se completa al llegar el DTE | Sin OC; registro directo de la factura |
| D6 | Gasto diferido para pagos anuales anticipados | Fuera de alcance (fase 4 opcional) | Incluir ya |

## Global Constraints

- Ningún asiento contable cambia por la migración: la contabilidad de los mismos flujos, antes y
  después, se compara con un test de caracterización (Task 0.1).
- Un PR por fase, con un commit por tarea, sobre `master` integrado: las tareas de una fase tocan
  las mismas funciones y apilar PRs choca con cómo se mergea. No se mergea sin que el usuario lo pida.
- Invariantes: I1 (cero `any`), I4/I5 (datos en hooks de feature), I9 (formularios con
  `zodResolver`), I10 (lógica en `services.py`), I12 (ADR-0215 pasa a Accepted antes de la fase 2),
  I13 (presentación con `defineEntity`), I14 (cero N+1 en listas de contratos y OC).
- Dev server: confirmar Mutagen antes de cualquier comando; migraciones de datos con `--dry-run`
  primero.

## Review Focus

- Un `STORABLE` con `track_inventory=False`: recepción, factura, NC/ND, boleta de compra, devolución y
  conteo de inventario deben tratarlo como hoy tratan al consumible.
- Notas de crédito y débito de compra de servicios: hoy cargan la cuenta de ingreso (error a corregir,
  Task 0.3), y el test debe fijar el comportamiento nuevo, no el viejo.
- Contrato con períodos impagos: la tarea diaria genera uno por período, nunca dos para el mismo.
- Productos de suscripción con más de un contrato activo: la migración reparte los datos sin perder
  el monto de cada contrato.
- Categorías mixtas (productos de varios tipos) al reasignar cuentas de gasto.

---

## Fase 0 — Preguntar por atributo (sin cambiar datos)

### Task 0.1: Test de caracterización contable (PR 1)

**Files:**
- Create: `backend/accounting/tests/test_posting_by_product_kind.py`

- [ ] Fixture con un producto de cada tipo actual (almacenable, consumible, fabricable con stock,
  servicio, suscripción), cuentas configuradas distintas por tipo.
- [ ] Para cada uno, recorrer: OC → recepción → factura (y boleta) → NC de compra; venta → despacho →
  boleta → NC de venta. Guardar `(cuenta, debe, haber)` por asiento.
- [ ] Marcar con `xfail(strict=True)` las dos filas que hoy están mal (NC/ND de compra de servicio con
  cuenta de ingreso; NC de suscripción con gasto genérico) para que Task 0.3 las voltee.
- [ ] Correr: `DEBUG=1 CACHE_BACKEND=locmem CHANNEL_BACKEND=locmem venv/bin/python -m pytest accounting/tests/test_posting_by_product_kind.py`.

### Task 0.2: Predicado único por atributo (PR 2)

**Files:**
- Create: `backend/inventory/product_traits.py`
- Modify: `accounting/services.py` (mapper de recepción `:1668`, factura `:1606`), `billing/strategies/dte.py:776`,
  `billing/note_checkout_service.py:841,1117`, `billing/invoice_from_lines.py:28,188`,
  `billing/selectors.py:444`, `billing/services.py:770,1286`, `purchasing/services.py:623,1478`,
  `purchasing/selectors.py:129`, `sales/services.py:682,1083,1254,1300`, `sales/return_services.py:24`,
  `sales/draft_cart_service.py:745`, `inventory/selectors.py:281,428`, `core/management/commands/audit_document_integrity.py:30`,
  `core/management/commands/backfill_document_links.py:112,122`, `production/*` (los `!= SERVICE`).
- Modify: `inventory/strategies/product_type.py` (las estrategias leen el atributo).
- Test: `backend/inventory/tests/test_product_traits.py` + test estático que falla si aparece
  `product_type in (`/`product_type__in=` fuera de `product_traits.py`, `strategies/` y migraciones.

**Interfaces:**
- Produces: `tracks_stock(p) -> bool` (`p.track_inventory and strategy.allows_stock_moves`),
  `is_service(p)`, `is_deliverable(p)` (no servicio), `supports_returns(p)`, y sus filtros ORM
  `Q_tracks_stock()`, `Q_service()`, `Q_deliverable()`.

- [ ] Escribir los predicados y sus `Q` (un solo lugar para la regla).
- [ ] Reemplazar cada tupla de tipos por el predicado. Ojo: `SERVICE`+`SUBSCRIPTION` → `is_service`;
  `STORABLE`+`CONSUMABLE` en el informe de stock → `tracks_stock` (el consumible sale del informe, que
  hoy lo lista con stock cero).
- [ ] La entrega programada (`billing/services.py:1286`) pasa a usar `is_service`, incluyendo
  suscripciones.
- [ ] Test de caracterización en verde (salvo los dos `xfail`).

### Task 0.3: Corregir cuentas en NC/ND y OC de suscripción (PR 3)

**Files:**
- Modify: `billing/strategies/dte.py:776`, `billing/note_checkout_service.py:841`,
  `purchasing/tasks.py:96`, `inventory/signals.py:184-204`, `inventory/subscription_service.py:33`.

- [ ] NC/ND: `is_sale` → `get_income_account`; compra → `get_expense_account` si no hay stock, puente de
  recepción si hay. Una sola función `note_line_account(product, is_sale)` en lugar de las dos copias.
- [ ] OC de suscripción con la tasa de impuesto del producto (la misma que usa la línea de OC manual).
- [ ] `calculate_next_payment_date` lee `subscription.recurrence_period`, no el del producto.
- [ ] La señal deja de sobrescribir `amount` de contratos existentes (solo sincroniza si el contrato no
  tiene monto propio). Es un parche hasta la fase 1.
- [ ] El avance por pago verifica `period_date == next_payment_date` antes de avanzar (no doble avance).
- [ ] Voltear los `xfail` de Task 0.1.

### Task 0.4: Frontend lee atributos, no tipos (PR 4)

**Files:**
- Create: `frontend/lib/product-traits.ts`: espejo de `inventory/product_traits.py` sobre
  `product_type` + `track_inventory`, que las respuestas ya traen. No hacen falta campos nuevos en
  los serializers, y la fase 2 solo cambia los dos módulos de rasgos.
- Modify: `features/billing/utils/salesNoteAdapter.ts:57`, `features/orders/entity-view/noteLogisticsLine.entity.ts:19`,
  `features/purchasing/components/checkout/Step4_Receipt.tsx:55-57`, `features/purchasing/components/PurchaseCheckoutWizard.tsx:241`,
  `lib/workflow-status.ts:211`, `features/_shared/entity-view/orderLine.entity.tsx:84-85`,
  `features/pos/utils/product-availability.ts:36`, `hooks/useStockValidation.ts:63`,
  `features/inventory/entity-view/product.entity.tsx:146` (Stock oculto si `!track_inventory`).

- [ ] Reemplazar los `Set([...tipos])` por el helper.
- [ ] `npm run type-check`, `npm run lint`, `npm run test -- features/billing features/purchasing features/pos`.

---

## Fase 1 — El contrato (`Subscription`) con datos propios

### Task 1.1: Modelo y migración de esquema (PR 5)

**Files:**
- Modify: `backend/inventory/models.py` (`Subscription`), `backend/purchasing/models.py` (`PurchaseOrder`).
- Create: migraciones de `inventory` y `purchasing`.

**Interfaces (campos nuevos en `Subscription`):** `direction` (`PURCHASE`), `is_variable_amount`,
`payment_day_type`, `payment_day`, `payment_interval_days`, `renewal_notice_days`,
`default_invoice_type`, `tax_rate` (o FK al impuesto, igual que la línea de OC), `next_period_date`
(renombre de `next_payment_date`). `supplier` se mantiene como nombre de columna en esta fase.
**En `PurchaseOrder`:** `subscription` (FK nullable, `PROTECT`), `subscription_period` (date), con
`UniqueConstraint(subscription, subscription_period, condition=~Q(status="CANCELLED"))`.

- [ ] Migración de esquema con valores por defecto nulos.
- [ ] Migración de datos 1: copiar al contrato los campos de pago del producto (cada contrato recibe
  los del suyo). El `amount` del contrato **no** se toca.
- [ ] Migración de datos 2: rellenar `PurchaseOrder.subscription/subscription_period` desde
  `[METADATA] subscription_id=…, period_date=…` en `notes`. Reportar las que no casen.
- [ ] Índice `(status, next_period_date)` para la tarea diaria.

### Task 1.2: Servicio del contrato (PR 6)

**Files:**
- Modify: `backend/inventory/services.py` (`SubscriptionService`), `inventory/subscription_service.py`
  (cálculo de fechas, ya solo con datos del contrato), `inventory/subscription_views.py`,
  `inventory/subscription_serializers.py`.
- Test: `inventory/tests/test_subscription_contract.py`.

**Interfaces:**
- `SubscriptionService.create(product, party, start_date, amount, recurrence_period, ...)` bajo
  `@transaction.atomic`; valida `is_service(product)` y `product.can_be_purchased`.
- `update(contract, **changes)`: cambios de monto/período rigen desde el próximo período no generado.
- `pause`, `resume`, `cancel(at_period_end: bool)`, `expire_due()` (contratos con `end_date` vencido).
- `periods_to_generate(contract, until) -> list[date]`.

- [ ] Vistas ≤20 líneas por acción (I10); el `ModelViewSet` crea y edita por el servicio.
- [ ] El serializer deja de leer campos de pago desde `product.*`.
- [ ] Selector de lista sin N+1 (`select_related("product", "supplier")`, anotación de OC impagas por
  contrato con `Subquery`/`Count`), test de número de consultas.

### Task 1.3: Generación por período (PR 7)

**Files:**
- Modify: `backend/purchasing/tasks.py`, `backend/purchasing/models.py` (`on_fully_paid` y
  `_handle_subscription_advancement` se eliminan), `purchasing/services.py:628-665` (la recepción ya no
  crea contratos con `get_or_create`).
- Test: `purchasing/tests/test_subscription_orders_batched.py` (ampliar).

- [ ] La tarea genera una OC por cada período con `period_date <= hoy + aviso`, incluidos los atrasados,
  y avanza `next_period_date` en la misma transacción. Duplicados imposibles por la restricción única
  (capturar `IntegrityError` como «ya generado»).
- [ ] Monto fijo: OC confirmada + recepción automática del servicio (D4). Monto variable: OC en
  borrador con tarea de hub (D5).
- [ ] Notificación `SUBSCRIPTION_OC_CREATED` sin cambios.
- [ ] Recepción de una OC manual con un servicio y «iniciar contrato» marcado (Step 4): crea un contrato
  **nuevo** por línea, con el monto de la línea; ya no reutiliza uno existente.
- [ ] Contratos vencidos (`end_date < hoy`) pasan a `EXPIRED` en la misma tarea.
- [ ] Aviso de renovación: notificación `renewal_notice_days` antes de `end_date`.

### Task 1.4: Frontend del contrato (PR 8)

**Files:**
- Create: `frontend/features/purchasing/components/SubscriptionDrawer.tsx` (alta y edición del contrato),
  `features/purchasing/components/subscription/schema.ts` (Zod), `features/purchasing/entity-view/subscription.entity.ts`
  (si aún no existe con `defineEntity`).
- Modify: `features/purchasing/components/SubscriptionsClientView.tsx` («Nueva suscripción» abre
  `SubscriptionDrawer`, no `ProductDrawer lockedType="SUBSCRIPTION"`), `features/purchasing/hooks/useSubscriptions.ts`
  (mutaciones create/update), `features/inventory/components/product/ProductSubscriptionTab.tsx`
  (pasa a lista de contratos de solo lectura en la ficha del producto, con «Nuevo contrato»).
- Test: `SubscriptionDrawer.test.tsx`, schema tests.

- [ ] Formulario: producto (selector filtrado a servicios comprables), proveedor, monto / monto
  variable, período, tipo y día de pago, inicio, indefinido/fin, aviso, documento por defecto, impuesto.
- [ ] Vista del contrato: próximo período, OC generadas por período con su estado de pago, deuda
  vencida (suma de OC impagas).
- [ ] `npm run type-check && npm run lint && npm run test -- features/purchasing features/inventory`.

---

## Fase 2 — Migración de tipos y retiro de campos (requiere ADR-0215 Accepted)

### Task 2.1: Inventario previo en el dev server (sin PR)

- [x] Mutagen conectado; luego, en el contenedor: contar productos por tipo, contratos activos por
  producto, categorías mixtas (categoría con productos de más de un tipo) y si
  `default_subscription_expense_account` / `default_consumable_account` difieren de las de servicio y
  gasto general.
- [x] Anotar el resultado en el issue #611.

### Task 2.2: Migración de datos de tipos (PR 9)

**Files:**
- Create: migración de datos en `inventory` + comando `migrate_product_types --dry-run`.
- Modify: `inventory/models.py` (`Type` sin `CONSUMABLE`/`SUBSCRIPTION`; `save()` sin la rama de tipos
  sin stock), `inventory/strategies/product_type.py` (quedan 3 estrategias; la de Bien elige cuenta por
  `track_inventory`), `accounting/models.py` (retirar 2 cuentas de suscripción; renombrar la de
  consumibles).

- [x] `CONSUMABLE` → `STORABLE`, `track_inventory=False`.
- [x] `SUBSCRIPTION` → `SERVICE`.
- [~] Cuentas: si un producto migrado tenía como cuenta efectiva la de suscripción y su categoría no — descartado: sin migración de datos (2026-12-13).
  tiene `expense_account`: categoría solo de esos productos → se le asigna; categoría mixta → se crea
  subcategoría «<categoría> · contratos» y se reporta.
- [~] Usar `QuerySet.update` (salta `edit_policy`) y crear filas de historial con motivo «ADR-0215». — descartado: sin migración de datos (2026-12-13).
- [x] Repetir el test de caracterización: mismos asientos.
- [~] Reversa: la migración guarda `(id, tipo_anterior)` en una tabla temporal hasta la fase 3. — descartado: sin migración de datos (2026-12-13).

### Task 2.3: Retirar campos de suscripción del producto (PR 10)

**Files:**
- Modify: `inventory/models.py` (eliminar los 14 campos y su `FormMeta`), `inventory/serializers.py:372,607-611,888-890`,
  `inventory/signals.py` (eliminar `product_subscription_sync`), `inventory/pricing_write.py:274`,
  `inventory/pricing_migration.py:70`, `core/management/commands/setup_demo_data.py` (los productos de
  suscripción pasan a servicios + contratos), `purchasing/analytics.py:22-24` (bucket «suscripción» =
  líneas con `subscription` no nulo), `inventory/product_analytics.py`, `inventory/selectors.py:428-451`
  (`recurring` = contrato activo).
- Modify (frontend): `components/selectors/ProductTypeSelector.tsx` (3 opciones), `features/inventory/components/ProductDrawer.tsx:59-62,229-248,539-560,679-689`,
  `features/inventory/components/product/schema.ts` (fuera todo el bloque de suscripción y la regla de
  UoM del consumible), `ProductInventoryTab.tsx:39` (el interruptor de stock se habilita para Bien),
  `types/entities.ts`, `types/pos.ts`, `features/pos/types/index.ts`, `features/inventory/types/index.ts`,
  `lib/badge-resolvers.ts:230-233`, `lib/utils.ts:416-420`, `ProductCard.tsx`/`product-card-model.ts`,
  `product.entity.tsx:105-163`, `productAnalyticsRegistry.ts`, `features/settings/*` (cuentas),
  `ProductClientView.tsx:152,315-325`.
- Docs: ADR-0144 y ADR-0148 (segmentos), `docs/00-context/domain-glossary.md`, `docs/20-contracts/state-map.md`.

- [x] Backend: `ruff check` + `ruff format --check` en lo tocado; `pytest inventory purchasing billing sales accounting production`.
- [x] Frontend: type-check, lint, tests de inventory/purchasing/pos/billing/settings.
- [x] Demo: `setup_demo_data` en una base limpia sin errores.

### Task 2.4: Limpieza (PR 11, después de una semana en el dev server)

- [x] Sin tabla de reversa ni comando: el usuario decidió no migrar datos (2026-12-13), los ambientes se re-siembran.
- [x] ADR-0215 → Accepted (en #725).
- [ ] Cerrar #611 al mergear #724 y #725.

## Fase 3 (opcional, fuera de este plan)

- Gasto diferido para pagos anuales anticipados (D6): cuenta de gasto anticipado y asiento mensual.
- `direction=SALE`: contratos de cobro recurrente a clientes (mantenciones, arriendo de equipos) que
  generan OV o factura por período.

---

## Cómo se gestiona cada caso después del cambio

### A. Servicio con contrato recurrente (ej. arriendo, internet, licencia de software)

1. **Catálogo, una sola vez.** Inventario → Productos → Nuevo → tipo **Servicio**: nombre
   («Internet fibra»), categoría (define la cuenta de gasto), «Puede ser comprado» activo, «Puede ser
   vendido» inactivo. Sin proveedor, sin monto, sin fechas: el producto no es el contrato.
2. **Contrato.** Compras → Suscripciones → Nueva suscripción (o «Nuevo contrato» desde la ficha del
   producto): producto, proveedor, monto (o «monto variable»), período (mensual…), día de pago fijo o
   cada N días, inicio, indefinido o fecha de fin, aviso de renovación, documento esperado
   (factura/boleta) e impuesto. Se pueden tener dos contratos del mismo servicio con proveedores o
   montos distintos.
   - Alternativa: comprar el servicio en una OC normal y, en la recepción (Step 4), marcar «iniciar
     contrato» con su fecha de inicio; se crea un contrato nuevo con el monto de la línea.
3. **Cada período (tarea diaria).** Con `renewal_notice_days` de anticipación, se genera la OC del
   período enlazada al contrato:
   - Monto fijo: OC confirmada y servicio recibido con fecha = inicio del período. Contabilidad:
     recepción Dr gasto (cuenta de la categoría o de servicios) / Cr puente de recepción.
   - Monto variable: OC en borrador con tarea en el hub; al llegar el DTE se completa el monto y se
     confirma.
4. **Factura y pago.** Se registra la factura del proveedor contra la OC (Dr puente / Cr proveedores)
   y se paga desde tesorería como cualquier OC. El pago ya **no** mueve el contrato.
5. **Impago.** Si enero no se paga, febrero se genera igual. La ficha del contrato muestra dos OC
   vencidas y la deuda total; proveedores refleja ambas.
6. **Cambios.** Subir el monto o cambiar el día de pago rige desde el próximo período sin generar.
   Pausar detiene la generación; reanudar retoma desde el período siguiente (sin generar los pausados).
   Cancelar «al final del período» o «hoy». Con fecha de fin, el contrato pasa a Vencido solo y avisa
   antes según `renewal_notice_days`.

### B. Venta de un servicio único en el POS (ej. diseño, plastificado, corte)

1. **Catálogo.** Producto tipo **Servicio**, «Puede ser vendido» activo, precio base (fijo o abierto)
   en la pestaña Precios, categoría con cuenta de ingreso de servicios. Si también se encarga a
   terceros, activar «Puede ser comprado».
2. **Venta.** En el POS aparece en la grilla sin indicador de stock y siempre disponible. Se agrega al
   carrito como cualquier producto; con precio abierto, el cajero ingresa el monto.
3. **Checkout.** Igual que hoy: OV + boleta/factura + pago. La entrega es inmediata: la línea queda
   entregada sin movimiento de stock ni costo de venta. Contabilidad: Dr caja / Cr ingreso por
   servicios + IVA débito.
4. **Corrección.** Una NC devuelve el ingreso (cuenta de ingreso, corregido en Task 0.3) sin
   devolución física: los servicios no admiten devolución de stock.
5. **Si el servicio lo presta un tercero dentro de una OT** (servicio tercerizado), sigue igual: línea
   de material `is_outsourced` con proveedor y precio; su costo entra a la OT sin mover stock.
6. **No hay contrato.** Un servicio vendido no crea `Subscription`; la recurrencia de venta queda para
   la fase 3 (`direction=SALE`).

### C. Cómo se crea cada tipo

| Quiero registrar… | Tipo | Configuración clave | Qué hace el sistema |
|---|---|---|---|
| Papel, tinta, mercadería para reventa | **Bien** | «Controlar stock» activo, UoM base, bodega de recepción, proveedor preferido | Movimientos de stock, costo promedio, cuenta de inventario y costo de venta |
| Útiles de aseo, insumos de oficina (ex consumible) | **Bien** | «Controlar stock» inactivo, categoría con cuenta de gasto | Sin stock; la recepción carga gasto directo. No aparece en el informe de stock |
| Tarjetas de presentación, talonarios | **Fabricable** | BOM, etapas de impresión, «Controlar stock» (fabricado a stock) o no (a pedido), «Permite entrega inmediata» | OT por línea (ADR-0204); no se compra |
| Diseño, plastificado, instalación | **Servicio** | Vendible y/o comprable, precio base si se vende | Sin stock, entrega inmediata, ingreso o gasto de servicios; usable como tercerizado en OT |
| Arriendo, internet, software mensual | **Servicio** + **contrato** | Servicio comprable; el contrato lleva proveedor, monto, período y fechas | Una OC por período, se pague o no |

## Verificación final

- Test de caracterización contable idéntico antes y después de la fase 2.
- `pytest` completo en el backend y `npm run test` en el frontend.
- Navegador en el dev server: crear un Bien sin stock y comprarlo; crear un servicio y venderlo en el
  POS; crear un contrato mensual, ejecutar «inspección» y ver la OC del período; dejar un período
  impago y comprobar que el siguiente se genera.

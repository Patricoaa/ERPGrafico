# Fase 5 de #276: consumidores del frontend + minors diferidos de las fases 1-4 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** POS, selectores, tarjetas y tipos leen `list_price_gross` / `effective_price` / `price_mode`; la guardia `ALLOWED_FRONTEND` queda vacía; y se cierran los minors diferidos de las fases 1-4 (corregidos o decididos con motivo).

**Architecture:** Primero cambian los consumidores (tarjetas y selectores, luego el POS) y al final se quitan los campos viejos de los tipos, para que cada tarea compile por sí sola. El POS deja de caer a `sale_price` cuando falla `effective-sale-price`: el resultado del precio pasa a ser una unión discriminada (`fixed | open`) o un error que se muestra sin agregar la línea. Los minors de backend tocan el motor, la escritura de ajustes y la migración 0041, que todavía no se aplicó en el dev server.

**Tech Stack:** Next.js 16, TypeScript, TanStack Query, vitest + Testing Library (Node 24); Django 5 + DRF, pytest.

**Spec:** `docs/superpowers/specs/2026-11-28-pricing-unification-design.md` (§Otros consumidores, §Fases 5, §Criterios de aceptación). ADR-0163. Minors: ledgers de las fases 1-4 (listados en la tarea 7).

## Global Constraints

- Zero `any`. No se usan colores Tailwind crudos, solo tokens semánticos. Los componentes compartidos se importan por barrel. No hay `useQuery`/`useMutation` en componentes ni `@/lib/api` fuera de `features/*/api|hooks`.
- ADR-0151: el bruto es la autoridad; la UI nunca convierte neto a bruto ni escribe `1.19`. El neto se deriva con `@/lib/vat`.
- Campos de lectura (lista): `list_price_gross`, `list_price_net` (null si OPEN o sin base), `price_mode: "FIXED" | "OPEN" | "SURCHARGE" | "INHERIT"`, `effective_price` (bruto con ajustes, cantidad 1), `min_variant_price_gross`.
- `GET /sales/pricing/effective-sale-price/`: `{price_gross, price_net, source, rule_id}`; `source="OPEN"` trae `price_gross=null`; sin base responde 409 `{"error": "El producto no tiene precio base configurado. Defínelo en la ficha del producto."}`.
- Copia: «Precio abierto» (no «Precio dinámico») en tarjetas, selectores y POS.
- Se ejecuta con Node 24. Desde `frontend/`: `source ~/.nvm/nvm.sh && nvm use 24 >/dev/null && npx vitest run --project '!storybook' <rutas>`; DoD: `npm run type-check && npm run lint`.
- Backend desde `backend/`: `DEBUG=1 CACHE_BACKEND=locmem CHANNEL_BACKEND=locmem venv/bin/python -m pytest <rutas> -q`.
- Guardia: cada archivo que queda sin aciertos se quita de `ALLOWED_FRONTEND` en la misma tarea (`core/tests/test_sale_price_fields_gate.py`, ratchet).
- La migración `inventory/0041` se puede editar porque no se aplicó en ninguna base persistente (el dev server está pendiente de migrar). No se ejecuta en el dev server en este plan.

## Review Focus

1. **POS: `effective-sale-price` falla (409 sin base, red caída):** se muestra el error del backend y la línea no se agrega ni cambia; nunca entra una línea en $0 de un producto de precio fijo (tarea 2).
2. **POS: cambiar la cantidad o la unidad de una línea de precio abierto ya tasada:** conserva el precio ingresado; no lo resetea a 0 (tarea 2).
3. **Un borrador restaurado sin `price_mode` en la línea:** el bloqueo de checkout por precio abierto sin precio sigue funcionando leyendo el producto del catálogo (tarea 2).
4. **Variante que hereda una plantilla abierta en el selector de variantes:** muestra «Precio abierto», no $0 (tarea 1).
5. **Un ajuste FIXED / PACKAGE_FIXED con precio 0** no se puede guardar por ninguna vía, y si existe en datos, el motor lo ignora en vez de cobrar 0 (tarea 4).

---

### Task 1: Tarjetas y selectores leen el precio nuevo

**Files:**
- Modify: `frontend/features/inventory/utils/productCardModel.ts` (`getPrice`, `getAction`)
- Modify: `frontend/features/inventory/entity-view/product.entity.tsx` (`productListPrice` delega en `getPrice`)
- Modify: `frontend/components/selectors/ProductSelector.tsx`, `frontend/components/selectors/ProductGridPicker/VariantSelectorModal.tsx`, `frontend/features/production/components/steps/ProductSelectionStep.tsx`
- Modify: `docs/20-contracts/component-selectors.md:405`
- Modify: `backend/core/tests/test_sale_price_fields_gate.py` (quitar las 4 entradas)
- Test: `frontend/features/inventory/utils/__tests__/productCardModel.test.ts`, `frontend/components/selectors/__tests__/product-card-model.test.ts`, `frontend/components/selectors/__tests__/ProductSelector.test.tsx`, `frontend/components/selectors/__tests__/VariantSelectorModal.test.tsx`

**Interfaces:**
- Produces: `getPrice(product: BaseProduct): CardPrice` — `price_mode === "OPEN"` → `{kind:"dynamic", gross:null}`; plantilla con variantes y `min_variant_price_gross > 0` → `{kind:"from"}`; si no `{kind:"fixed", gross: Number(list_price_gross) || 0}`. `getAction`: `configure` si `has_variants || price_mode === "OPEN"`.
- `productListPrice(p)` en `product.entity.tsx` queda como `getPrice(p)` (o se elimina y el campo usa `getPrice`); no hay dos implementaciones.
- Precio de una variante en `VariantSelectorModal`: `price_mode === "OPEN"` → «Precio abierto»; si no `Number(v.effective_price ?? v.list_price_gross) || 0`.

- [ ] **Step 1: Tests que fallan** (fixtures con `list_price_gross` / `price_mode`, sin `sale_price*` ni `is_dynamic_pricing`):
  - `productCardModel.test.ts`: `"OPEN es precio abierto y se configura"` → `getPrice({price_mode:"OPEN", list_price_gross:null}).kind === "dynamic"` y `getAction(..., ctx) === "configure"`; `"fijo lee list_price_gross"` → `{kind:"fixed", gross:1450}`.
  - `VariantSelectorModal.test.tsx`: `"variante de plantilla abierta muestra Precio abierto"` → texto `Precio abierto` y no `$0`; `"variante fija muestra effective_price"`.
  - `ProductSelector.test.tsx`: `"producto OPEN muestra Precio abierto"` (chip), `"fijo muestra list_price_gross IVA inc."`.
- [ ] **Step 2:** correr los cuatro tests → FAIL.
- [ ] **Step 3:** implementar en los archivos listados. `ProductSelectionStep` muestra `MoneyDisplay` de `list_price_gross` (antes mostraba el neto `sale_price`) o «Precio abierto». Chip del selector: «Precio abierto». Actualizar la línea del contrato `component-selectors.md` (campos y copia). Quitar de `ALLOWED_FRONTEND`: `VariantSelectorModal.tsx`, `ProductSelector.tsx`, `productCardModel.ts`, `ProductSelectionStep.tsx`.
- [ ] **Step 4:** tests de la tarea + `features/inventory components/selectors features/production` + guardia → PASS; `npm run type-check`.
- [ ] **Step 5: Commit** `feat(selectors): tarjetas y selectores leen list_price/price_mode (#276)`.

### Task 2: POS sin fallback a `sale_price`

**Files:**
- Create: `frontend/features/pos/utils/effectivePrice.ts`
- Modify: `frontend/features/pos/hooks/useCart.ts`, `frontend/features/pos/hooks/useProducts.ts:58` (campos), `frontend/features/pos/components/CartItem.tsx:211`, `frontend/features/pos/components/POSClientView.tsx:330-334` (`handleItemUomChange`), `frontend/features/pos/utils/validation.ts`
- Modify: `backend/core/tests/test_sale_price_fields_gate.py` (quitar `CartItem.tsx`, `useCart.ts`, `validation.ts`)
- Test: `frontend/features/pos/utils/__tests__/effectivePrice.test.ts`, `frontend/features/pos/utils/__tests__/validation.open-price.test.ts`, `frontend/features/pos/hooks/__tests__/useCart.price.test.tsx`

**Interfaces:**
- Produces (en `effectivePrice.ts`):
  - `type EffectivePrice = { kind: "fixed"; net: number; gross: number } | { kind: "open" }`
  - `parseEffectivePrice(data: unknown): EffectivePrice` — `source === "OPEN"` o `price_gross === null` → `open`; si no, números de `price_net`/`price_gross`; lanza `Error` si faltan.
  - `isOpenPriceItem(item: Pick<CartItem, "id" | "price_mode">, products: Product[]): boolean` — `(item.price_mode ?? products.find(p => p.id === item.id)?.price_mode) === "OPEN"`.
- `useCart().fetchEffectivePrice(product, qty, uomId): Promise<EffectivePrice | null>` — `null` si la llamada falla; antes de devolver `null` muestra el error con `showApiError(error, "No se pudo obtener el precio.")` (el mensaje 409 del backend llega al usuario).
- Comportamiento:
  - `addProductToCart`: `null` → no agrega ni actualiza; `open` → agrega con precio 0 y `price_mode: "OPEN"` en la línea, y `toast.info("Ingrese el precio de {nombre}")`.
  - `updateQuantity` y `handleItemUomChange`: si la línea es de precio abierto (`isOpenPriceItem`), no consultan precio y recalculan totales con el `unit_price_gross` que ya tiene; `null` → no cambian la línea.
  - `CartItem` muestra «Editar precio» si `isOpenPriceItem`. `validateCheckoutReady` usa `isOpenPriceItem` y el mensaje pasa a «Hay productos de precio abierto sin precio. Asigne un precio unitario antes de continuar.»
  - `useProducts` pide `list_price_gross,price_mode,effective_price` en lugar de `sale_price,sale_price_gross` (hoy el POS ni siquiera pedía `is_dynamic_pricing`).

- [ ] **Step 1: Tests que fallan:**
  - `effectivePrice.test.ts`: `"OPEN es open"` (`{source:"OPEN", price_gross:null}`), `"fijo lee bruto y neto"` (`{price_gross:1450, price_net:1218}` → `{kind:"fixed", gross:1450, net:1218}`), `"sin precio lanza"`; `isOpenPriceItem` con `price_mode` en la línea y con fallback al catálogo (borrador restaurado).
  - `validation.open-price.test.ts`: línea OPEN con `unit_price_net 0` → `valid:false` con el mensaje nuevo; con precio > 0 → `valid:true`.
  - `useCart.price.test.tsx` (mock de `../contexts/POSProvider`, `../operator`, `@/hooks/useVatRate`, `../api/posApi`, `sonner`, `../utils/stock-calculator` con `validateStock` válido): `"si el precio falla no agrega la línea"` → `addItem` no llamado y se mostró el error; `"OPEN se agrega en 0 con price_mode OPEN"`; `"cambiar la cantidad de una línea OPEN conserva el precio y no consulta"` → `getEffectiveSalePrice` no llamado y `updateItem` con `unit_price_gross` igual al previo.
- [ ] **Step 2:** correr → FAIL.
- [ ] **Step 3:** implementar según Interfaces; quitar las 3 entradas de la guardia.
- [ ] **Step 4:** `features/pos` + guardia → PASS; `npm run type-check`.
- [ ] **Step 5: Commit** `fix(pos): sin fallback a sale_price; precio abierto por price_mode (#276)`.

### Task 3: Tipos sin campos viejos y guardia vacía

**Files:**
- Modify: `frontend/types/entities.ts`, `frontend/features/inventory/types/index.ts`, `frontend/features/pos/types/index.ts`, `frontend/types/pos.ts`
- Modify: fixtures y stories que aún usan los campos (`ProductCatalog.stories.tsx`, `ProductCard.stories.tsx`, `ProductGrid.stories.tsx`, `ProductCatalogCard.test.tsx`, `product-availability.test.ts`, `pricingForm.test.ts`, `productCardModel.test.ts`), `frontend/lib/__tests__/selector-defaults.contract.test.ts` (quitar `price_inheritance_mode`)
- Modify: `backend/core/tests/test_sale_price_fields_gate.py`, `docs/10-architecture/adr/0163-precio-de-venta-como-reglas.md`

**Interfaces:**
- Se eliminan `sale_price`, `sale_price_gross`, `is_dynamic_pricing`, `price_inheritance_mode`, `price_surcharge`, `price_surcharge_gross`, `uom_prices` y las interfaces `ProductUoMPrice` de los cuatro archivos de tipos. El `Product` del POS (ambos archivos) gana `list_price_gross?: string | number | null`, `price_mode?: PriceMode | null` y `effective_price?: string | number | null`.
- Guardia: `ALLOWED_FRONTEND: dict[str, str] = {}` y el patrón de escritura también marca declaraciones opcionales de tipo: `rf"\b{_FIELDS}[\"']?\??\s*[=:]"`.

- [ ] **Step 1: Test que falla:** `test_patterns_catch_optional_type_fields` → `_hits` marca `is_dynamic_pricing?: boolean` y `sale_price_gross?: string`, y sigue sin marcar `sale_price_from_gross(` ni `effective_sale_price`.
- [ ] **Step 2:** correr la guardia → FAIL.
- [ ] **Step 3:** cambiar el patrón; quitar los campos de los tipos y de los fixtures; vaciar `ALLOWED_FRONTEND` (dejar el comentario de que terminó vacía en la fase 5). ADR-0163 §Implementación ítem 5: *Hecho* con enlace a este plan.
- [ ] **Step 4:** guardia + `npx vitest run --project '!storybook'` (suite completa de unidad) + `npm run type-check` + `npm run lint` → PASS. `grep -rnwE "sale_price|sale_price_gross|is_dynamic_pricing|price_inheritance_mode|price_surcharge(_gross)?|uom_prices" frontend/{features,components,hooks,app,lib,types}` → sin resultados.
- [ ] **Step 5: Commit** `refactor(types): fuera sale_price*/is_dynamic_pricing; ALLOWED_FRONTEND vacía (#276)`.

### Task 4: Motor y escritura de ajustes (minors fases 1-3)

**Files:**
- Modify: `backend/inventory/pricing_engine.py` (`_apply`, `_sort_key`), `backend/inventory/pricing_inputs.py:56-61` (`_template_base`), `backend/inventory/pricing_write.py` (`_apply_adjustments`, `save_adjustment_rule`), `backend/inventory/models.py` (`PricingRule.save`), `backend/inventory/sales_impact_selector.py:177-179`
- Test: `backend/inventory/tests/test_pricing_engine.py`, `test_pricing_write.py`, `test_pricing_resolution.py`, `test_pricing_rule_constraints.py`, `test_pricing_parity.py`

**Interfaces:**
- `_sort_key(scope: int, rule: PricingRule) -> tuple[int, int, Decimal, int, int]`.
- `_apply`: un FIXED / PACKAGE_FIXED cuyo total es `<= 0` devuelve `None` (la regla no aplica).
- `_template_base`: una plantilla cuya BASE propia es `SURCHARGE` devuelve `(None, None)`.
- `validate_adjustment_price(rule: PricingRule, *, error_path: str) -> None` en `pricing_write.py`: si `rule.active` y `rule_type in ("FIXED", "PACKAGE_FIXED")` y ni `fixed_price_gross` ni `fixed_price` es `> 0` → `ValidationError({error_path: ["Un ajuste de precio fijo necesita un precio mayor a 0."]})`. Se llama antes de `rule.save()` en `_apply_adjustments` (`{path}.{i}.fixed_price_gross`) y en `save_adjustment_rule` (`fixed_price_gross`).
- `PricingRule.save`: con `layer == BASE` fija `operator="GE"`, `min_quantity=0`, `max_quantity=None` antes de guardar (el default `min_quantity=1.0` violaba I1).
- `sales_impact_selector`: `price_source__in=("BASE",)` sin `LIST`/`UOM_PRICE` (la migración `sales.0025` ya los mapeó a `BASE`/`RULE`).

- [ ] **Step 1: Tests que fallan:** `test_package_fixed_zero_is_ignored`, `test_fixed_zero_is_ignored` (engine: resuelve la base); `test_adjustment_fixed_zero_rejected_in_product_pricing` (ruta `pricing.adjustments.0.fixed_price_gross`) y `test_adjustment_fixed_zero_rejected_in_rule_endpoint` (400 en `/pricing-rules/`); `test_template_surcharge_base_is_no_base` (`NoBasePrice`, no `base_mode="SURCHARGE"` con bruto `None`); `test_base_save_normalizes_condition` (crear BASE sin `min_quantity` guarda con 0); `test_two_products_each_have_active_base` (I2 es por producto); `test_parity_inactive_template` y `test_parity_own_surcharge_over_open_template` (línea y listado dan OPEN) en `test_pricing_parity.py`.
- [ ] **Step 2:** correr → FAIL (salvo los que fijan comportamiento ya correcto: anotarlo en el ledger).
- [ ] **Step 3:** implementar según Interfaces.
- [ ] **Step 4:** `pytest inventory sales/tests -q` → PASS.
- [ ] **Step 5: Commit** `fix(pricing): ajuste fijo en 0 no se guarda ni se cobra; base normaliza su condición (#276)`.

### Task 5: Migración 0041 (minors de la fase 3, tarea 2)

**Files:**
- Modify: `backend/inventory/pricing_migration.py`
- Test: `backend/inventory/tests/test_pricing_migration.py`

**Interfaces:**
- `migrate_prices_to_rules` cuenta `no_uom` (producto vendible sin `uom`: se crea su BASE con `uom` nula y se lista en `stdout` como `  sin unidad base: {nombre} (id {pk})`) y `history_closing` (ver abajo) en el `dict` que devuelve.
- Historial: si el último `HistoricalPricingRule` traspasado de una BASE FIXED tiene un bruto distinto del bruto de la BASE creada, se agrega una fila `~` con el bruto actual, fechada en el último `history_date` del producto y con `history_change_reason=CHANGE_REASON`.

- [ ] **Step 1: Tests que fallan:** `test_override_variant_zero_gross_becomes_open` (cuenta en `zero_to_open`), `test_dynamic_override_variant_becomes_open`, `test_surcharge_variant_without_surcharge_gets_zero_surcharge_base`, `test_product_without_uom_is_reported` (`no_uom == 1`), `test_history_closing_row_when_latest_differs`.
- [ ] **Step 2:** correr → FAIL (los que ya pasen fijan comportamiento: ledger).
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** `pytest inventory/tests/test_pricing_migration.py -q` → PASS.
- [ ] **Step 5: Commit** `fix(pricing): la migración 0041 reporta productos sin unidad y cierra el historial (#276)`.

### Task 6: Editor de precios (minors de la fase 4)

**Files:**
- Modify: `frontend/features/inventory/components/product/ProductPriceEditor.tsx`
- Test: `frontend/features/inventory/components/product/__tests__/ProductPriceEditor.test.tsx`, `backend/inventory/tests/test_product_pricing_read.py`

**Interfaces:**
- El editor muestra el mensaje de `errors.pricing` (raíz) y de `errors.pricing.base.mode` bajo «Precio base», con el estilo de `FormMessage` (`text-destructive`).
- Expansión sin índices: una fila sin `id` (nueva) se ve expandida salvo que el usuario la contraiga; el estado guarda `_key`s contraídos/expandidos. Se elimina `new-${i}`.

- [ ] **Step 1: Tests que fallan:** `"error en pricing.base.mode se muestra"` y `"error raíz de pricing se muestra"` (`setError` → texto visible); `"dos ajustes nuevos quedan expandidos y contraer uno no contrae el otro"`; backend `test_create_response_includes_pricing` (el POST de producto devuelve `pricing.base` y `adjustments`: si falla el refetch, el drawer sigue teniendo los ajustes).
- [ ] **Step 2:** correr → FAIL (el backend probablemente ya pasa: ledger).
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** `features/inventory` + `test_product_pricing_read.py` → PASS; type-check y lint.
- [ ] **Step 5: Commit** `fix(inventory): el editor muestra errores sin campo y expande filas nuevas por clave (#276)`.

### Task 7: Cierre de minors sin código y verificación final

**Files:**
- Modify: `docs/10-architecture/adr/0163-precio-de-venta-como-reglas.md` (§Consecuencias)

Minors que se cierran sin código, cada uno con su motivo en el ADR (una línea) o en el ledger:
- Redondeo al peso en unidades menores que la base (cm de un Metro a $150 → $2/cm): se mantiene; la venta en CLP redondea el unitario y el spec lo pide. Se documenta en §Consecuencias junto a la conversión proporcional Hoja→Resma del POS (ya documentada).
- Variantes OVERRIDE heredando `ProductUoMPrice`, variante INHERIT que convertía sus `ProductUoMPrice`, `_legacy_uom_adjustments`, ±1 peso del neto guardado, `get_effective_price_net` legado, ajustes de unidad no idempotentes: obsoletos (el modelo y las columnas ya no existen).
- SURCHARGE con total exacto 0: inalcanzable (I7, base fija > 0).
- BASE de categoría: la impide I1 (`product__isnull=False`).
- Constraints con literales: los `Q` de `Meta.constraints` no ven `PricingRule.Layer` (alcance de clase en Python); se dejan los literales.
- La migración importa código vivo (`accounting.vat`): lo exige ADR-0151 (aritmética de IVA solo en `vat.py`); se deja.
- Ruido en `stdout` de la migración y reversa con pérdida de `sales.0025`: documentados, se aceptan.
- 409 para productos legados en 0 no dinámicos: correcto por I3/I7; la migración los pasa a OPEN.

- [ ] **Step 1:** agregar las líneas al ADR.
- [ ] **Step 2:** warnings: `pytest inventory sales -q -W default 2>&1 | grep -i "pric" | sort | uniq -c`; si alguno sale de código de precios, corregirlo; si no, anotar «sin warnings de precios» en el ledger.
- [ ] **Step 3:** verificación completa: `npx vitest run --project '!storybook'`, `npm run type-check`, `npm run lint`, `pytest inventory sales billing core/tests/test_sale_price_fields_gate.py -q` → PASS.
- [ ] **Step 4: Commit** `docs(adr-0163): fase 5 hecha y minors diferidos cerrados (#276)`.

**Fuera del plan (requiere decisión del usuario):** abrir un issue para clonar LdM entre variantes (deshabilitado en la fase 4); migrar el dev server y revisar fases 3-5 en el navegador.

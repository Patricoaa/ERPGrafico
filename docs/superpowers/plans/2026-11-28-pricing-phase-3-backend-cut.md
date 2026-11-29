# Precio de venta como reglas: fase 3 (backend en un solo corte): plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** que en el backend todo precio de venta sea una `PricingRule`. Se agregan `layer` y `base_mode`, se migran datos e historial, `Product.pricing` pasa a ser el único punto de escritura, y se eliminan las columnas de precio de `Product` y el modelo `ProductUoMPrice`.

**Architecture:**
- El motor puro de las fases 1–2 (`pricing_engine.resolve_price`) pasa a leer la base desde reglas BASE, que carga `pricing_inputs`.
- La escritura vive en un módulo nuevo, `inventory/pricing_write.py`, que hace el upsert por diferencia en la misma transacción que el producto.
- La lectura del precio de lista en listados es una anotación `Subquery` en el selector base.
- Tres migraciones en orden: esquema, datos más historial, y borrado de columnas.

**Tech Stack:** Django 5 / DRF, simple_history, pytest (`DEBUG=1 CACHE_BACKEND=locmem CHANNEL_BACKEND=locmem venv/bin/python -m pytest` desde `backend/`), ruff.

**Spec:** `docs/superpowers/specs/2026-11-28-pricing-unification-design.md` (secciones Modelo, Invariantes, Resolución, API, Otros consumidores, Migración, Guardia; fase 3) y ADR-0163.

**Precondición:** PR #378 (fases 1–2) mergeado. La rama `feat/pricing-backend-cut` sale de `master` con #378 adentro, en un worktree nuevo `../ERPGrafico-wt-pricing-p3`. Para comparar contra el código previo se usa un worktree temporal, **nunca `git stash`**.

**Alcance:** solo backend. El frontend queda roto en lo que lee o escribe `sale_price*`, `is_dynamic_pricing`, `price_inheritance_mode`, `price_surcharge*` y `uom_prices` hasta las fases 4–5. El spec lo acepta, y el PR de esta fase lo dice en la descripción.

## Global Constraints

- ADR-0151: el bruto manda. Toda conversión pasa por `accounting.vat` (`gross_from_net`, `net_from_gross`, `sale_price_from_input`); nada de `1.19` ni `get_vat_multiplier()` aritmético (lo verifica `core/tests/test_vat_arithmetic_gate.py`).
- `PricingRule` **nunca se borra** (deletion-policy). Quitar una regla de `pricing` la desactiva (`active=False`).
- Zero N+1 (ADR-0118): el listado de productos no aumenta su conteo de queries; ningún serializer hace queries.
- Vistas ≤ 20 líneas; la lógica en servicios. Grafos de objetos en servicios con `@transaction.atomic`.
- Valores de enums (exactos):
  - `PricingRule.Layer`: `BASE`, `ADJUSTMENT`.
  - `PricingRule.BaseMode`: `FIXED`, `OPEN`, `SURCHARGE`.
  - `price_mode` de lectura: `FIXED`, `OPEN`, `SURCHARGE`, `INHERIT`.
  - Fuente del motor (`source`): `BASE`, `RULE`, `OPEN`.
  - `SaleLine.PriceSource`: `BASE`, `RULE`, `MANUAL`, `OPEN`.
- Invariantes I1–I7 del spec, con su redacción exacta (ver tarea 1 y tarea 4).
- La unidad de la BASE es siempre `Product.uom`; `sale_uom` no se usa para precios.
- Las suscripciones (`product_type="SUBSCRIPTION"`) no tienen base ni `pricing`.
- Commits con la línea `Co-Authored-By` del harness.

## Review Focus

1. **PATCH de producto sin la clave `pricing`**: no toca ninguna regla. Test en la tarea 4.
2. **Variante INHERIT de una plantilla sin BASE**: si la variante es vendible, guardar responde 400 (I3). Si el dato ya está mal, el motor lanza `NoBasePrice` y `effective-sale-price` responde 409, no 500. Tests en las tareas 3 y 4.
3. **Pasar la base de FIXED a OPEN** con ajustes activos en el mismo payload: 400 (I4). Con los ajustes ya desactivados en el payload: OK. Test en la tarea 4.
4. **Activar `can_be_sold` sin `pricing.base`** en un producto que no tenía base: 400 en `pricing.base`. Test en la tarea 4.
5. **Producto `OPEN` en el listado y en el detalle**: `effective_price` y `list_price_gross` son `null`, sin excepción en el serializer y sin 0. Test en la tarea 5.

---

### Task 1: Esquema `layer` / `base_mode` y constraints

**Files:**
- Modify: `backend/inventory/models.py` (`PricingRule`)
- Create: `backend/inventory/migrations/0040_pricingrule_layer_base_mode.py` (con `makemigrations`; revisar el nombre)
- Test: `backend/inventory/tests/test_pricing_rule_constraints.py`

**Interfaces:**
- Produces:
  - `PricingRule.Layer` (`TextChoices`: `BASE`, `ADJUSTMENT`).
  - `PricingRule.BaseMode` (`TextChoices`: `FIXED`, `OPEN`, `SURCHARGE`).
  - Campos `layer = CharField(max_length=10, choices=Layer, default=ADJUSTMENT, db_index=True)` y `base_mode = CharField(max_length=10, choices=BaseMode, null=True, blank=True)`.
  - Constraints con estos nombres:
    - `pricingrule_base_shape` (I1 + mode): BASE ⇒ `product` no nulo, `category` nulo, `start_date` y `end_date` nulos, `operator="GE"`, `min_quantity=0`, `max_quantity` nulo, `base_mode` no nulo. ADJUSTMENT ⇒ `base_mode` nulo.
    - `pricingrule_one_active_base` (I2): `UniqueConstraint(fields=["product"], condition=Q(layer="BASE", active=True))`.
    - `pricingrule_fixed_base_positive` (I7): `layer="BASE" & base_mode="FIXED"` ⇒ `fixed_price_gross > 0`.

- [ ] **Step 1: Escribir los tests que fallan** (con `db`; cada uno espera `IntegrityError` dentro de `transaction.atomic()`):
  - `test_base_requires_product_and_no_category`;
  - `test_base_rejects_dates_and_quantity_condition` (`end_date` set → error; `min_quantity=5` → error);
  - `test_base_requires_mode` y `test_adjustment_rejects_mode`;
  - `test_one_active_base_per_product` (la segunda BASE activa falla; una segunda BASE `active=False` se puede crear);
  - `test_fixed_base_requires_positive_gross` (`fixed_price_gross=0` falla; `base_mode="OPEN"` sin precio se puede crear);
  - `test_existing_rules_default_to_adjustment` (`PricingRule.objects.create(...)` sin `layer` → `ADJUSTMENT`).
- [ ] **Step 2: Correr** `venv/bin/python -m pytest inventory/tests/test_pricing_rule_constraints.py -q`. Esperado: FAIL (`layer` no existe).
- [ ] **Step 3: Implementar** los campos y las constraints, y luego `venv/bin/python manage.py makemigrations inventory -n pricingrule_layer_base_mode`. `HistoricalPricingRule` recibe los campos por simple_history.
- [ ] **Step 4: Correr** el test, más `inventory/tests/test_pricing_engine.py inventory/tests/test_pricing_parity.py` y `venv/bin/python manage.py makemigrations --check --dry-run`. Esperado: todo PASS y "No changes detected".
- [ ] **Step 5: Commit** `feat(pricing): PricingRule.layer/base_mode con invariantes I1, I2 e I7 (#276)`.

---

### Task 2: Migración de datos e historial

**Files:**
- Create: `backend/inventory/pricing_migration.py` (la lógica, recibe `apps`; la migración solo la llama)
- Create: `backend/inventory/migrations/0041_prices_to_rules.py` (`RunPython(forward, reverse_noop)`)
- Create: `backend/sales/migrations/0025_price_source_base.py` (`AlterField` de `price_source` con las choices nuevas más `RunPython`: `LIST` → `BASE`, `UOM_PRICE` → `RULE`)
- Modify: `backend/sales/models.py` (`SaleLine.PriceSource`: `BASE`, `RULE`, `MANUAL`, `OPEN`)
- Test: `backend/inventory/tests/test_pricing_migration.py`

**Interfaces:**
- Produces: `migrate_prices_to_rules(apps, *, stdout=None) -> dict[str, int]`. Devuelve los conteos `bases_fixed`, `bases_open`, `bases_surcharge`, `zero_to_open`, `uom_adjustments` y `history_rows`, y escribe en `stdout` los nombres de los productos `zero_to_open`.

**Reglas (del spec, §Migración):**
- Por cada producto con `can_be_sold=True`, `product_type != "SUBSCRIPTION"` y sin `parent_template` (o variante OVERRIDE o SURCHARGE), se crea una BASE con `uom_id = product.uom_id`:
  - `is_dynamic_pricing` → `OPEN`;
  - si no, `sale_price_gross > 0` → `FIXED` con ese bruto;
  - si no, `OPEN` y se suma a `zero_to_open`.
- Variante `OVERRIDE`: BASE `FIXED` con su propio bruto (o `OPEN` si es 0). Variante `SURCHARGE`: BASE `SURCHARGE` con `fixed_price_gross = price_surcharge_gross or gross_from_net(price_surcharge)`. Variante `INHERIT`: nada.
- Nombre de la regla: `"Precio base"`.
- Cada `ProductUoMPrice` pasa a ser un `ADJUSTMENT` `FIXED` con su `uom_id`, `operator="GE"`, `min_quantity=0` y `fixed_price_gross=price_gross`, con nombre `"Precio por <uom.name>"`.
- **Historial:** por cada BASE `FIXED` creada, se recorre `HistoricalProduct` del producto ordenado por `(history_date, history_id)`. Por cada valor distinto de `sale_price_gross > 0` (el primero con `history_type="+"`, los siguientes `"~"`) se crea un `HistoricalPricingRule` con los campos de la BASE, ese `fixed_price_gross` (neto derivado con `net_from_gross`), `history_date`, `history_user_id` y `history_change_reason="migrado desde Product.sale_price_gross"`. Esto se hace con `bulk_create` de historiales y **sin** `save()` (no debe generar un historial "ahora").
- Las reglas `ADJUSTMENT` existentes no se tocan.

- [ ] **Step 1: Escribir los tests que fallan** (fixture `transactional_db` con `MigrationExecutor`: migrar a `inventory 0040`, crear datos con `apps.get_model`, migrar a `0041` y verificar con los modelos de ese estado):
  - `test_fixed_base_from_gross`: producto con bruto 1450 → una BASE `FIXED` activa, `fixed_price_gross == 1450`, `fixed_price == 1218`, `uom_id == product.uom_id`.
  - `test_dynamic_becomes_open`.
  - `test_zero_gross_sellable_becomes_open_and_is_reported`: el conteo `zero_to_open == 1` y el nombre aparece en `stdout`.
  - `test_not_sellable_and_subscription_get_no_base`.
  - `test_variants_by_mode` (INHERIT: sin BASE; OVERRIDE 1500: BASE `FIXED` 1500; SURCHARGE con recargo bruto 600: BASE `SURCHARGE` con 600).
  - `test_uom_price_becomes_adjustment`.
  - `test_history_carried_to_base_rule`: bruto 1000 y luego 1200, con dos `history_date` distintas → 2 filas en `HistoricalPricingRule` con esos brutos y fechas, y ninguna con la fecha de la migración.
  - `test_sale_line_list_becomes_base` (prueba de la migración de `sales`: `LIST` → `BASE`).
- [ ] **Step 2: Correr** `venv/bin/python -m pytest inventory/tests/test_pricing_migration.py -q`. Esperado: FAIL (no existen el módulo ni la migración).
- [ ] **Step 3: Implementar** `pricing_migration.py` y las dos migraciones. Dependencias: `0041` depende de `0040` y de la última migración de `sales`; `sales.0025` depende de `0024`. En `SaleLine.PriceSource`, `OPEN = "OPEN", _("Precio abierto")`.
- [ ] **Step 4: Correr** el test, y además migrar contra una copia de la BD del dev server: `ssh pato@192.168.1.86 'cd ERPGrafico && docker compose exec -T backend python manage.py migrate inventory 0041 --plan'` (solo el plan, sin aplicar). Esperado: tests PASS y el plan lista `0040`, `0041` y `sales.0025`.
- [ ] **Step 5: Commit** `feat(pricing): migración de precios de Product a reglas BASE con historial (#276)`.

---

### Task 3: El motor lee la base desde reglas; OPEN y sin base

**Files:**
- Modify: `backend/inventory/pricing_engine.py`, `backend/inventory/pricing_inputs.py`
- Modify: `backend/inventory/services.py` (`PricingService.get_effective_sale_price`, `get_product_price`, `bulk_annotate_pricing`)
- Modify: `backend/sales/pricing_views.py` (`NoBasePrice` → 409)
- Modify: `backend/sales/services.py` (`_resolve_price_provenance`)
- Test: `backend/inventory/tests/test_pricing_engine.py`, `test_pricing_parity.py` (se reescriben sus fixtures sobre reglas BASE), `backend/sales/tests/test_effective_sale_price_endpoint.py`, `backend/sales/tests/test_sale_line_pricing_provenance.py`

**Interfaces:**
- Consumes: `PricingRule.Layer` y `BaseMode` (tarea 1).
- Produces:

```python
@dataclass(frozen=True)
class PricingContext:              # reemplaza la versión de fases 1-2
    product_id: int
    category_id: int | None
    template_id: int | None
    base_uom: UoMRef | None
    base_mode: str | None          # "FIXED" | "OPEN" | None (sin base) — SURCHARGE se resuelve a FIXED aquí
    base_gross: Decimal | None     # en base_uom; None si OPEN o sin base
    base_rule: PricingRule | None  # la BASE que da el precio (propia, o la de la plantilla si INHERIT)
    surcharge_gross: Decimal = Decimal("0")
    inherits_template_rules: bool = False

class NoBasePrice(Exception): ...  # en pricing_engine

PriceResolution.price_gross: Decimal | None
PriceResolution.list_price_gross: Decimal | None
PriceResolution.source: "BASE" | "RULE" | "OPEN"
```

- `uom_base_overrides` desaparece: los precios por UoM ahora son ajustes.
- `resolve_price`:
  - `base_mode == "OPEN"` → `PriceResolution(None, None, None, "OPEN")`;
  - `base_gross is None` → `raise NoBasePrice`;
  - sin ajuste ganador → `PriceResolution(base, base, ctx.base_rule, "BASE")`.
- `load_pricing_inputs` lee las BASE activas de `owner_ids` en la misma query de reglas y las separa por `layer`:
  - **BASE propia `FIXED`/`OPEN`:** se usa tal cual y `inherits_template_rules=False`.
  - **Sin BASE propia y con plantilla:** usa la de la plantilla con `inherits_template_rules=True`.
  - **BASE propia `SURCHARGE`:** la base es la de la plantilla más el recargo; `base_rule` es la propia, `surcharge_gross` es su `fixed_price_gross` e `inherits_template_rules=True`.
  - **Sin BASE ni plantilla:** `base_mode=None`.
- `get_product_price` devuelve `Decimal | None`. `bulk_annotate_pricing` anota `None` en ambos campos si es OPEN, y también si lanza `NoBasePrice`; en ese caso registra un `logger.warning` con el id. No se cae el listado.
- `get_effective_sale_price` devuelve `{"price": None, "price_gross": None, "price_net": None, "source": "OPEN", "rule_id": None}` si es OPEN. Si no, agrega `source` y `rule_id`.
- `_resolve_price_provenance`: `source == "OPEN"` → `price_source=OPEN`, `pricing_rule=None`, `list_unit_price_gross=None`. Si no, igual que hoy, con `BASE`/`RULE`.

- [ ] **Step 1: Ajustar y escribir los tests que fallan**:
  - **Motor** (sin BD): `test_open_base_returns_no_price`, `test_missing_base_raises`, `test_base_resolution_carries_base_rule` (sin ajustes → `rule` es la BASE y `source == "BASE"`). Además se reemplazan los usos de `uom_base_overrides` por un ajuste con `uom_id` y se mantiene la aserción de precio.
  - **Paridad** (con `db`): la fixture crea BASEs en vez de `sale_price_gross`, y se agregan `test_parity_open_product` (línea `price_gross is None`, listado `None`) y `test_parity_surcharge_base_rule`.
  - **Endpoint:** `test_open_product_returns_null_price` (200, `price_gross` `None`, `source == "OPEN"`) y `test_missing_base_returns_409`.
  - **Provenance:** `test_open_line_records_open_source` y `test_base_line_records_base_rule` (`pricing_rule` es la BASE y `price_source == "BASE"`).
- [ ] **Step 2: Correr** `venv/bin/python -m pytest inventory/tests/test_pricing_engine.py inventory/tests/test_pricing_parity.py sales/tests/test_effective_sale_price_endpoint.py sales/tests/test_sale_line_pricing_provenance.py -q`. Esperado: FAIL en los nuevos.
- [ ] **Step 3: Implementar** según **Interfaces**. Las columnas viejas de `Product` todavía existen, pero el motor ya no las lee.
- [ ] **Step 4: Correr** el mismo comando más `inventory/tests/test_pricing_resolution.py` (reescribir sus fixtures sobre BASE; las aserciones de precio no cambian, salvo `source` `LIST` → `BASE`). Esperado: PASS.
- [ ] **Step 5: Commit** `feat(pricing): el motor resuelve la base desde reglas BASE; OPEN y NoBasePrice explícitos (#276)`.

---

### Task 4: Escritura `Product.pricing` e invariantes de servicio

**Files:**
- Create: `backend/inventory/pricing_write.py`
- Modify: `backend/inventory/validators.py` (parsear `pricing` como JSON del multipart, igual que `boms`; también `variant_updates[i].pricing`)
- Modify: `backend/inventory/serializers.py` (`ProductWriteSerializer.pricing = serializers.JSONField(write_only=True, required=False)`; `PricingRuleSerializer`: expone `layer` y `base_mode`, rechaza crear o editar BASE con 400 en `layer`, valida solape)
- Modify: `backend/inventory/services.py` (`create_product`, `update_product` y `variant_updates` llaman a `apply_product_pricing`; se elimina la escritura de `uom_prices`, `sale_price*`, `price_inheritance_mode` y `price_surcharge*`)
- Test: `backend/inventory/tests/test_pricing_write.py`

**Interfaces:**
- Consumes: modelo de la tarea 1.
- Produces:

```python
def apply_product_pricing(product: Product, payload: dict | None, *, error_prefix: str = "pricing") -> None
def ensure_sellable_has_base(product: Product, *, error_prefix: str = "pricing") -> None   # I3
def validate_adjustment_overlap(rule: PricingRule, *, error_path: str) -> None              # 400 si indistinguible
```

**Comportamiento:**
- **Sin payload:** `apply_product_pricing(product, None)` no hace nada.
- **Base:** `payload["base"]` es `{"id"?, "mode", "gross"?}`. `mode` ∈ `FIXED | OPEN` en productos, y `INHERIT | FIXED | SURCHARGE` en variantes.
  - Se crea o actualiza la BASE activa con `uom_id = product.uom_id`.
  - `INHERIT` desactiva la BASE propia.
  - Cambiar de modo se hace actualizando la misma fila.
- **Ajustes:** `payload["adjustments"]` es una lista de dicts con los campos de un ajuste más `id` opcional.
  - Con `id` de una regla del producto (`layer=ADJUSTMENT`) se actualiza; un `id` ajeno da 400 en `pricing.adjustments.{i}.id`.
  - Sin `id` se crea.
  - Las ADJUSTMENT del producto que no vienen se desactivan.
  - Si la clave `adjustments` no viene, los ajustes no se tocan.
  - En variantes, `adjustments` da 400 en `pricing.adjustments`.
- **Invariantes** (todas dan 400 con `serializers.ValidationError({ruta: [mensaje]})`):
  - I4: base OPEN con algún ajuste activo resultante;
  - I5: SURCHARGE sin plantilla;
  - I7: FIXED con `gross <= 0`;
  - I3: con `ensure_sellable_has_base` después de aplicar, también cuando solo cambia `can_be_sold`.
- **Solape:** dos ADJUSTMENT activas del mismo alcance (producto o categoría), misma `priority`, mismo `uom_id`, misma `(operator, min_quantity, max_quantity)` y fechas que se solapan.
- **Bruto manda:** `net_write_to_gross` sobre `fixed_price`/`fixed_price_gross` de cada ajuste.
- **Rutas de error:**
  - producto: `pricing.base.gross`, `pricing.adjustments.{i}.<campo>`;
  - variantes inline: `variant_updates.{i}.pricing.base.gross`.

- [ ] **Step 1: Escribir los tests que fallan** (API con superusuario, `PATCH /api/inventory/products/{id}/` con `format="json"`; en `create` también multipart con `pricing` como string JSON):
  - `test_create_with_fixed_base_and_adjustment` (una BASE de 1450 y un ajuste "Mayorista" GE 10 a 1200; `fixed_price` de la BASE == 1218).
  - `test_create_sellable_without_base_is_400` (error en `pricing.base`).
  - `test_create_subscription_needs_no_base`.
  - `test_patch_without_pricing_leaves_rules` (Review Focus 1).
  - `test_missing_adjustment_is_deactivated_not_deleted`.
  - `test_foreign_adjustment_id_is_400`.
  - `test_open_with_active_adjustment_is_400` y `test_open_with_deactivated_adjustments_ok` (Review Focus 3).
  - `test_fixed_zero_is_400`.
  - `test_enable_can_be_sold_without_base_is_400` (Review Focus 4).
  - `test_variant_inherit_deactivates_own_base`, `test_variant_surcharge` y `test_variant_adjustments_rejected`.
  - `test_variant_inherit_of_template_without_base_is_400` (Review Focus 2).
  - `test_variant_updates_inline_pricing_error_path` (error en `variant_updates.0.pricing.base.gross`).
  - `test_overlapping_adjustments_400` y `test_step_adjustments_ok` (GE 5 y GE 10 no se solapan).
  - `test_pricing_rule_endpoint_rejects_base` (`POST /api/inventory/pricing-rules/` con `layer="BASE"` → 400).
  - `test_deactivating_last_base_via_rules_endpoint_is_400` (`PATCH {active: false}` sobre la BASE → 400; la BASE no es editable por ese endpoint).
- [ ] **Step 2: Correr** `venv/bin/python -m pytest inventory/tests/test_pricing_write.py -q`. Esperado: FAIL.
- [ ] **Step 3: Implementar** según **Interfaces** y **Comportamiento**. Las vistas no cambian (≤ 20 líneas); todo va en `pricing_write.py` y `ProductService`.
- [ ] **Step 4: Correr** el test, más `inventory/tests/test_pricing_rule_deactivate.py` (de #377, si ya está mergeado) y `inventory/tests/test_product_serializers_gross.py` (ajustar sus casos de `sale_price*` a `pricing`). Esperado: PASS.
- [ ] **Step 5: Commit** `feat(pricing): Product.pricing con upsert por diferencia e invariantes I3-I5 (#276)`.

---

### Task 5: Lectura (precio de lista anotado, `price_mode` y `pricing` en el detalle)

**Files:**
- Modify: `backend/inventory/selectors.py` (`get_product_base_queryset` llama a `annotate_list_price`)
- Create: función `annotate_list_price(qs: QuerySet[Product]) -> QuerySet[Product]` en `backend/inventory/pricing_inputs.py`
- Modify: `backend/inventory/serializers.py` (`ProductSerializer`, `ProductListSerializer`, `ProductSimpleSerializer`: `list_price_gross`, `list_price_net`, `price_mode`; `effective_price*` y `min_variant_price_gross` aceptan `None`; detalle con `pricing` de lectura más `inherited_adjustments`)
- Modify: `backend/inventory/views.py` (`ordering_fields`: `sale_price` → `list_price_gross`)
- Test: `backend/inventory/tests/test_product_pricing_read.py`

**Interfaces:**
- Produces:
  - `annotate_list_price(qs)` anota tres campos con `Subquery` y `Coalesce`, sin N+1:
    - `annotated_list_price_gross`: la BASE activa propia si es FIXED; la de la plantilla más el recargo si la propia es SURCHARGE; la de la plantilla si no hay propia; `None` si es OPEN o no hay base;
    - `annotated_price_mode`: `FIXED`, `OPEN`, `SURCHARGE` o `INHERIT`, con `Case`/`When`;
    - `annotated_list_price_net` no se anota: el serializer lo deriva con `net_from_gross` (aritmética en Python, sin query).
  - Lectura del detalle: `pricing = {"base": {"id", "mode", "gross", "net"} | None, "adjustments": [...], "inherited_adjustments": [...]}`.
    - `adjustments` son los `ADJUSTMENT` del producto (activos e inactivos), con los mismos campos que `PricingRuleSerializer`.
    - `inherited_adjustments` son los activos de categoría y, en variantes INHERIT o SURCHARGE, los de la plantilla, con `{id, name, scope: "category"|"template", rule_type, fixed_price_gross, discount_percentage, operator, min_quantity, max_quantity, uom}`.
    - Se cargan con un `Prefetch` en el queryset del detalle, nunca dentro del serializer.

- [ ] **Step 1: Escribir los tests que fallan**:
  - `test_list_exposes_list_price_and_mode` (FIXED 1450 → `list_price_gross == 1450`, `list_price_net == 1218`, `price_mode == "FIXED"`);
  - `test_list_open_product_nulls` (Review Focus 5: `list_price_gross`, `effective_price` y `effective_price_net` son `None`, y el status es 200);
  - `test_list_inherit_and_surcharge_variants` (`INHERIT` → precio de la plantilla, `price_mode == "INHERIT"`; `SURCHARGE` 600 → 2050);
  - `test_list_ordering_by_list_price`;
  - `test_list_query_count_constant` (`CaptureQueriesContext` sobre `GET /api/inventory/products/`: 3 productos y luego 9 dan el mismo conteo);
  - `test_detail_pricing_block` (base, ajustes incluidos los inactivos, heredados de categoría);
  - `test_detail_query_count_constant_in_variants` (plantilla con 2 variantes y luego con 6 dan el mismo conteo).
- [ ] **Step 2: Correr** `venv/bin/python -m pytest inventory/tests/test_product_pricing_read.py -q`. Esperado: FAIL.
- [ ] **Step 3: Implementar.** En el detalle, las variantes anidadas toman `effective_price` de `bulk_annotate_pricing`, aplicado a la lista de variantes en la vista, como ya hace `list()`. Esto elimina el fallback por fila de `get_effective_price`. Si el fallback sigue siendo alcanzable desde otro serializer, se deja con un `logger.warning` (patrón `[N+1 ZERO-POLICY]` de `get_qty_reserved`).
- [ ] **Step 4: Correr** el test, más `inventory/tests/test_product_list_card_fields.py` y `inventory/tests/test_performance.py` (ajustar campos de precio). Esperado: PASS.
- [ ] **Step 5: Commit** `feat(pricing): listado y detalle exponen list_price, price_mode y pricing (#276)`.

---

### Task 6: Consumidores de backend sobre reglas

**Files (uno por fila del spec, §Otros consumidores):**
- `backend/sales/return_services.py`: la devolución sin línea de origen usa `PricingService.resolve_product_price(product, qty, date=fecha_devolución, uom=…)`. Si es OPEN o no hay base, exige `unit_price_gross` en el payload (400 en `items.{i}.unit_price_gross`).
- `backend/inventory/tasks.py`: `check_product_margin_task` usa la BASE `FIXED` resuelta (`load_pricing_inputs`) y omite OPEN.
- `backend/inventory/signals.py`: se elimina la detección de `_old_sale_price`. Un `post_save` de `PricingRule` con `layer=BASE` encola `check_product_margin_task` en `on_commit` (y uno por cada variante INHERIT si la BASE es de una plantilla).
- `backend/inventory/pricing_selector.py`:
  - `today` usa `annotate_list_price` del producto;
  - `_list_price_changes` lee el historial de la BASE activa del producto (o de la plantilla si es INHERIT), sobre `fixed_price_gross`;
  - `baseline` y `changes` se expresan en neto y bruto como hoy.
- `backend/inventory/sales_impact_selector.py`:
  - en `_segment_key_expression`, `price_source="BASE"` (y `"LIST"` por compatibilidad) va a `"list"`, y `"OPEN"` va a `"manual"`;
  - `rule_windows` excluye `layer=BASE`.
- `backend/inventory/product_analytics.py`: el histograma `"sale"` agrupa sobre `annotated_list_price_gross` (usa `annotate_list_price`).
- `backend/inventory/sourcing_selector.py`: `bom__product__sale_price` pasa a una `Subquery` del bruto de la BASE del producto del BOM, y el neto se deriva en Python.
- `backend/inventory/services.py`:
  - `generate_variants` ya no copia precios (las variantes nacen INHERIT, sin BASE);
  - se eliminan `bulk_set_surcharge`, `sync_variant_prices`, `variant_sale_price`, `resolve_variant_price`, `_net_writes_to_gross` (si queda sin usos) y `_uom_price_net_to_gross`.
- `backend/inventory/views.py`: se eliminan las acciones `sync-variant-prices` y `bulk-set-surcharge` (el frontend no las usa: `grep` sin resultados) y el `ProductUoMPriceViewSet`. `backend/inventory/urls.py`: sale la ruta `uom-prices`.
- `backend/inventory/price_rederivation.py` y `management/commands/audit_sale_prices.py`: quitar `Product` y `ProductUoMPrice` de las tablas auditadas; queda solo `PricingRule`.
- `backend/core/management/commands/setup_demo_data.py`: cada producto de demo recibe su `pricing.base` vía `apply_product_pricing`; el "Servicio con Precio Dinámico" queda OPEN.
- `backend/inventory/admin.py`: `list_display` sin `sale_price`.
- Test: `backend/inventory/tests/test_pricing_consumers.py`.

- [ ] **Step 1: Escribir los tests que fallan**:
  - `test_return_without_origin_uses_engine_price` (con un ajuste FIXED vigente, el precio de la devolución es el del ajuste);
  - `test_return_without_origin_open_requires_price` (400);
  - `test_margin_task_enqueued_on_base_change` (con `django_capture_on_commit_callbacks`);
  - `test_list_price_changes_reads_base_history` (dos ediciones de la BASE → dos cambios);
  - `test_rule_windows_excludes_base`;
  - `test_segment_base_counts_as_list`;
  - `test_sale_histogram_uses_list_price`;
  - `test_sourcing_selector_price_from_base`;
  - `test_generate_variants_creates_no_base`;
  - `test_removed_endpoints_404` (`POST …/sync-variant-prices/`, `…/bulk-set-surcharge/` y `GET /api/inventory/uom-prices/` → 404);
  - `test_setup_demo_data_creates_bases` (con `call_command("setup_demo_data")`, si el comando corre en tests sin servicios externos; si no, se omite con un ruling).
- [ ] **Step 2: Correr** `venv/bin/python -m pytest inventory/tests/test_pricing_consumers.py -q`. Esperado: FAIL.
- [ ] **Step 3: Implementar** cada consumidor según la lista.
- [ ] **Step 4: Correr** el test, más `inventory/tests/test_pricing_selector.py inventory/tests/test_sales_impact_selector.py inventory/tests/test_product_analytics.py inventory/tests/test_sourcing_selector.py` (ajustar sus fixtures a BASE). Esperado: PASS.
- [ ] **Step 5: Commit** `refactor(pricing): consumidores de backend leen precios desde reglas; se retiran endpoints de recargo y uom-prices (#276)`.

---

### Task 7: Borrar columnas de `Product` y `ProductUoMPrice`, y barrer los tests

**Files:**
- Modify: `backend/inventory/models.py`: salen `sale_price`, `sale_price_gross`, `is_dynamic_pricing`, `PriceInheritance`, `price_inheritance_mode`, `price_surcharge`, `price_surcharge_gross` y la clase `ProductUoMPrice`; `Product.save()` deja de derivar precios; se limpia `FormMeta.ui_layout` de esos campos.
- Create: `backend/inventory/migrations/0042_remove_product_sale_price_fields.py` (`makemigrations`; depende de `0041`).
- Create: `backend/inventory/testing.py` con `set_base_price(product: Product, gross: Decimal | int | None = None, *, mode: str = "FIXED") -> PricingRule` para los tests. Con `mode="OPEN"` ignora `gross`.
- Modify: los tests de backend que construyen `Product(sale_price=…)`, `sale_price_gross=…`, `is_dynamic_pricing=…`, `price_inheritance_mode=…` o `ProductUoMPrice` (hoy 33 archivos; listarlos con el `grep` del paso 1).
- Delete: los tests que solo prueban `Product.sale_price*` o `ProductUoMPrice` y ya no tienen sujeto: `test_sale_price_authority_zero_write.py` y `test_sale_price_authority_clear_gross.py` en sus partes de `Product`/`UoMPrice`; las partes de `PricingRule` se conservan. Mover a `test_pricing_rule_constraints.py` lo que siga aplicando.

- [ ] **Step 1: Listar el barrido**: `grep -rlE "sale_price(_gross)?\b|is_dynamic_pricing|price_inheritance_mode|price_surcharge|ProductUoMPrice|uom_prices" --include=*.py . | grep -v -E "venv|/migrations/"` desde `backend/`. Guardar la lista en el ledger.
- [ ] **Step 2: Escribir el test que falla** `test_product_has_no_sale_price_columns` en `test_pricing_rule_constraints.py`: `{f.name for f in Product._meta.get_fields()}` no contiene ninguno de los 6 campos, y `django.apps.apps.get_model("inventory", "ProductUoMPrice")` lanza `LookupError`. Correr → FAIL.
- [ ] **Step 3: Implementar** el borrado del modelo y la migración, y barrer los archivos del paso 1. En los tests, `Product.objects.create(..., sale_price_gross=X)` pasa a `p = Product.objects.create(...)` seguido de `set_base_price(p, X)`. En código, cada aparición restante es un error (las tareas 3 a 6 ya las retiraron).
- [ ] **Step 4: Correr** `venv/bin/python manage.py makemigrations --check --dry-run` y luego la suite completa `venv/bin/python -m pytest -q -p no:cacheprovider > ../.superpowers/sdd/<plan>/t7.log 2>&1; tail -1`. Esperado: "No changes detected" y todos PASS (sin `-k`, sin omitir apps).
- [ ] **Step 5: Commit** `feat(pricing)!: Product sin columnas de precio de venta; se elimina ProductUoMPrice (#276)`.

---

### Task 8: Guardia de CI y contratos

**Files:**
- Create: `backend/core/tests/test_sale_price_fields_gate.py` (`pytestmark = pytest.mark.ci_gate`, misma estructura que `test_vat_arithmetic_gate.py`)
- Modify: `docs/20-contracts/api-contracts.md` (Product: salen y entran campos; `pricing` con su forma; `PricingRule.layer` y `base_mode`; `effective-sale-price` con `source`, `rule_id`, `null` en OPEN y 409)
- Modify: `docs/10-architecture/data-flow.md` (procedencia del precio: `BASE` / `RULE` / `MANUAL` / `OPEN`)
- Modify: `docs/20-contracts/deletion-policy.md` (fila `PricingRule`: se desactiva, y quitarla de `pricing` también la desactiva)
- Modify: `docs/10-architecture/adr/0163-precio-de-venta-como-reglas.md` (§Implementación: fase 3 hecha)

**Interfaces:**
- Produces: la guardia, con patrones de **acceso a campo**:
  - `re.compile(r"(\.|\[[\"'])(sale_price(_gross)?|is_dynamic_pricing|price_inheritance_mode|price_surcharge(_gross)?|uom_prices)\b")`
  - `re.compile(r"\b(sale_price(_gross)?|is_dynamic_pricing|price_inheritance_mode|price_surcharge(_gross)?|uom_prices)\s*[=:]")`

  No deben marcar `sale_price_from_gross`, `sale_price_from_input`, `variant_sale_price`, `effective_sale_price` ni `audit_sale_prices`; un test unitario de los patrones lo fija.
  - **Exclusiones:** `migrations/`, `inventory/pricing_migration.py` (lee el esquema viejo vía `apps`) y el propio archivo de la guardia.
  - **Backend:** `ALLOWED_BACKEND = {}` (vacío).
  - **Frontend:** `ALLOWED_FRONTEND` es la lista actual de archivos con aciertos bajo `features`, `components`, `hooks`, `app`, `lib` y `types`, generada en el paso 3 con su motivo `"fase 4/5 de #276"`.
  - **Ratchet:** una entrada sin aciertos hace fallar el test.

- [ ] **Step 1: Escribir los tests que fallan**:
  - `test_patterns_ignore_function_names` (las 5 cadenas de arriba no hacen match; `product.sale_price`, `"sale_price_gross":` e `is_dynamic_pricing=True` sí);
  - `test_backend_has_no_sale_price_fields`;
  - `test_frontend_allowlist_only_shrinks`.
  - Correr: `venv/bin/python -m pytest core/tests/test_sale_price_fields_gate.py -q`. Esperado: FAIL (no existe).
- [ ] **Step 2: Implementar** la guardia.
- [ ] **Step 3: Generar `ALLOWED_FRONTEND`** corriendo el escaneo una vez y pegando la lista. Verificar que el backend da 0 aciertos.
- [ ] **Step 4: Actualizar los 4 documentos.** Correr la guardia, `core/tests/test_vat_arithmetic_gate.py` y la suite completa. Esperado: PASS.
- [ ] **Step 5: Commit** `test(pricing): ci_gate de campos de precio en Product y contratos actualizados (#276)`.

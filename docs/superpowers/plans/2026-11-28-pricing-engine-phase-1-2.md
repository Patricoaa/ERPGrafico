# Motor de precios único (fases 1–2 de #276): plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Registrar la decisión en un ADR y reemplazar los dos motores de precio actuales (`PricingService.resolve_product_price` y `ProductService.bulk_annotate_pricing`) por una función pura única, con desempate determinista y la regla de unidad, sin cambiar el modelo de datos.

**Architecture:** `inventory/pricing_engine.py` contiene solo dataclasses y una función pura `resolve_price`, sin ORM. `inventory/pricing_inputs.py` carga en bloque (un número de queries constante) el contexto y las reglas candidatas de una lista de productos. Los dos puntos de entrada existentes pasan a ser envoltorios: cargar y luego resolver.

**Tech Stack:** Django 5 / DRF, pytest (`DEBUG=1 CACHE_BACKEND=locmem CHANNEL_BACKEND=locmem venv/bin/python -m pytest` desde `backend/`), ruff.

**Spec:** `docs/superpowers/specs/2026-11-28-pricing-unification-design.md` (secciones "Resolución", "Fases" 1–2).

**Alcance:** solo las fases 1 y 2. Las fases 3 (backend corte único), 4 (frontend producto) y 5 (frontend consumidores) tienen planes propios que se escriben al cerrar esta. Aquí **no** se agregan campos (`layer`, `base_mode`), no se toca `Product` y no se maneja `OPEN` (sigue igual que hoy: precio de lista).

## Global Constraints

- ADR-0151: el bruto manda. Toda conversión neto↔bruto pasa por `accounting.vat.gross_from_net` / `net_from_gross`. No escribir `1.19` ni multiplicar por `get_vat_multiplier()` (lo verifica el `ci_gate` `core/tests/test_vat_arithmetic_gate.py`).
- Redondeo al peso: `quantize(Decimal("1"), rounding=ROUND_HALF_UP)`.
- Zero N+1 (ADR-0118): `bulk_annotate_pricing` hace un número de queries que no crece con las filas.
- Vistas ≤ 20 líneas; la lógica vive en servicios.
- `PriceResolution.source` mantiene en esta fase los valores `"LIST" | "UOM_PRICE" | "RULE"` (se renombran en la fase 3).
- Rama: `feat/pricing-engine`, creada desde `docs/pricing-unification-design` en el worktree `../ERPGrafico-wt-pricing-spec`. Commits con la línea `Co-Authored-By` indicada por el harness.

## Review Focus

1. **Línea en una unidad de otra categoría** (p. ej. vender "Tarjeta" en kg): el endpoint `effective-sale-price` responde 400 con mensaje, no 500. Test en la tarea 4.
2. **Cantidad 0 con PACKAGE_FIXED**: el precio unitario es el total del paquete, como hoy, y no hay división por cero. Test en la tarea 2.
3. **Variante cuya plantilla no viene en la lista o está inactiva**: el listado y la línea coinciden y usan la plantilla cargada por id (inactiva o no). Test en la tarea 3.
4. **Regla FIXED sin precio** (bruto y neto nulos): se salta y gana la siguiente candidata. Hoy el motor de línea falla con `UnboundLocalError`. Test en la tarea 2.
5. **Producto sin `uom`**: precio de lista, `source="LIST"`, sin aplicar reglas, igual que hoy. Test en la tarea 3.

---

### Task 1: ADR-0163

**Files:**
- Create: `docs/10-architecture/adr/0163-precio-de-venta-como-reglas.md`
- Modify: `docs/10-architecture/adr/README.md` (fila en el índice, después de 0162)
- Modify: `docs/10-architecture/adr/0151-bruto-autoridad-unica-del-precio-de-venta.md` (agregar al bloque **Relacionado** que el ADR-0163 cambia qué campos son autoritativos)

**Interfaces:** ninguna (documento).

- [ ] **Step 1: Escribir el ADR** con el mismo frontmatter que 0151 (`id: 0163`, `status: Accepted`, `date: 2026-11-28`, `author: backend-team + frontend-team`). Secciones: Contexto, Decisión, Consecuencias, Alternativas descartadas e Implementación. El contenido sale del spec: las secciones Modelo, Invariantes I1–I7, Resolución, API y Migración, y la tabla de enfoques como "Alternativas". No se copia la sección de UI completa: se resume en un párrafo y se enlaza el spec. En Implementación, listar las 5 fases y marcar la fase 2 como "en curso".
- [ ] **Step 2: Agregar la fila al índice** `README.md` con el mismo formato de la fila 0162 y estado `Accepted`.
- [ ] **Step 3: Verificar los enlaces**: `grep -o "([^)]*\.md)" docs/10-architecture/adr/0163-*.md` debe devolver solo rutas que existen (`test -f` sobre cada una, relativas al directorio del ADR).
- [ ] **Step 4: Commit** `docs(adr): ADR-0163 precio de venta como reglas de precio (#276)`.

---

### Task 2: Función pura `resolve_price`

**Files:**
- Create: `backend/inventory/pricing_engine.py`
- Create: `backend/inventory/tests/test_pricing_engine.py`
- Modify: `backend/inventory/services.py`: `PriceResolution` se mueve a `pricing_engine.py`; `services.py` lo reimporta (`from .pricing_engine import PriceResolution`) para no romper imports existentes.

**Interfaces:**
- Produces:

```python
@dataclass(frozen=True)
class UoMRef:
    id: int
    category_id: int
    ratio: Decimal

@dataclass(frozen=True)
class PricingContext:
    product_id: int
    category_id: int | None
    template_id: int | None
    base_uom: UoMRef | None              # Product.uom; None => solo precio de lista
    base_gross: Decimal                  # base en base_uom, ya resuelta por herencia (variant_sale_price)
    surcharge_gross: Decimal             # > 0 solo en variantes SURCHARGE
    inherits_template_rules: bool        # variante INHERIT o SURCHARGE
    uom_base_overrides: Mapping[int, Decimal]  # ProductUoMPrice propio (o de la plantilla si es variante) por uom_id

class IncompatibleUoM(ValueError): ...

@dataclass(frozen=True)
class PriceResolution:                   # movida desde services.py, mismos campos
    price_gross: Decimal
    list_price_gross: Decimal
    rule: "PricingRule | None"
    source: str                          # "LIST" | "UOM_PRICE" | "RULE"

def resolve_price(ctx: PricingContext, rules: Iterable["PricingRule"], quantity: Decimal,
                  uom: UoMRef | None, on_date: date, vat_multiplier: Decimal | None = None) -> PriceResolution
```

`rules` son instancias de `PricingRule`. Bastan los atributos: `id`, `product_id`, `category_id`, `uom_id`, `operator`, `min_quantity`, `max_quantity`, `rule_type`, `fixed_price`, `fixed_price_gross`, `discount_percentage`, `start_date`, `end_date`, `priority` y `active`. La función no accede a relaciones ni a la BD. Los tests usan instancias **sin guardar** (`PricingRule(id=…, product_id=…)`) y no requieren `db`.

**Algoritmo (lo que el test no determina):**

1. `uom is None` → `uom = ctx.base_uom`. Si `ctx.base_uom is None` → `PriceResolution(base_gross, base_gross, None, "LIST")`.
2. Base en la unidad de la línea:
   - `uom.id in ctx.uom_base_overrides` → ese valor, `source="UOM_PRICE"`;
   - `uom.id == base_uom.id` → `base_gross`, `source="LIST"`;
   - misma categoría → `base_gross * uom.ratio / base_uom.ratio`, redondeado al peso, `source="LIST"`;
   - otra categoría → `raise IncompatibleUoM`.
3. Candidatas: `active`, `start_date` nulo o `<= on_date`, `end_date` nulo o `>= on_date`, y además:
   - **regla de unidad:** `rule.uom_id == uom.id`, o bien `rule.uom_id is None and uom.id == base_uom.id`;
   - **alcance:** `product_id == ctx.product_id` (rango 0); `inherits_template_rules and product_id == ctx.template_id` (rango 1); `category_id == ctx.category_id` (rango 2). Si no es ninguno, se descarta;
   - **la condición de cantidad** se evalúa sobre `quantity` tal cual, sin conversión. Los operadores son los mismos de hoy; `BT` sin `max_quantity` equivale a `>= min`.
4. Orden: `(rango, -priority, -cota, start_date_desc_nulls_last, -id)`, donde `cota = min_quantity` para `GE/GT/EQ/BT` y `0` para `LE/LT`.
5. Recorrer en orden y quedarse con la primera que produzca precio:
   - **FIXED**: `fixed_price_gross`, o `gross_from_net(fixed_price, vat_multiplier)`. Si ambos son nulos, se salta.
   - **PACKAGE_FIXED**: el total igual que FIXED; unitario = `total / quantity` redondeado si `quantity > 0`, si no el total.
   - **En FIXED y PACKAGE_FIXED**, si la regla es de rango 1, se suma `surcharge_gross`.
   - **DISCOUNT_PERCENTAGE**: `base_línea * (1 - d/100)` redondeado. Si `d` es nulo, se salta.
   - Resultado: `PriceResolution(precio, base_línea, regla, "RULE")`.
6. Sin regla ganadora → `PriceResolution(base_línea, base_línea, None, source_de_la_base)`.

- [ ] **Step 1: Escribir los tests que fallan** en `test_pricing_engine.py`, sin `db`. Usar un helper `_ctx(**kw)` con `product_id=1, category_id=10, template_id=None, base_uom=UoMRef(1, 100, Decimal("1")), base_gross=Decimal("1000"), surcharge_gross=Decimal("0"), inherits_template_rules=False, uom_base_overrides={}` y un helper `_rule(id, **kw)` con `product_id=1, uom_id=1, operator="GE", min_quantity=Decimal("1"), rule_type="FIXED", priority=0, active=True`. Tests y aserciones:
  - `test_no_rules_returns_base` → `(1000, 1000, None, "LIST")`.
  - `test_fixed_rule_applies` → regla FIXED `fixed_price_gross=800`, `min_quantity=10`, qty 10 → `price_gross == 800`, `rule.id == 1`, `source == "RULE"`.
  - `test_package_fixed_divides_by_quantity` → total 6000, qty 4 → 1500.
  - `test_package_fixed_quantity_zero_returns_total` → qty 0, operador `GE`, `min_quantity=0` → 6000.
  - `test_discount_applies_on_line_base` → `discount_percentage=10` → 900.
  - `test_fixed_without_price_is_skipped` → regla id 2 FIXED sin precio con priority 5, regla id 1 FIXED 700 con priority 0 → gana id 1 con 700.
  - `test_narrower_step_wins_on_tie` → id 1 `GE 5` → 900, id 2 `GE 10` → 800; qty 12 → 800 (id 2); qty 7 → 900.
  - `test_priority_beats_narrower` → id 1 `GE 5` priority 1 → 900, id 2 `GE 10` priority 0 → 800; qty 12 → 900.
  - `test_scope_product_beats_category` → id 1 de categoría (`product_id=None, category_id=10`) priority 9 → 500, id 2 de producto priority 0 → 800 → gana 800.
  - `test_template_rules_only_when_inherits` → regla de `product_id=99` con `template_id=99`: con `inherits_template_rules=False` → base 1000; con `True` → precio de la regla.
  - `test_surcharge_added_to_template_fixed` → `template_id=99`, `inherits_template_rules=True`, `surcharge_gross=200`, regla FIXED 800 de la plantilla → 1000.
  - `test_rule_uom_must_match_line_uom` → regla con `uom_id=2`, línea en `UoMRef(1,…)` → base; línea en `UoMRef(2, 100, Decimal("10"))` → precio de la regla.
  - `test_rule_without_uom_only_in_base_uom` → regla `uom_id=None`; línea en uom 2 → no aplica; línea en uom 1 → aplica.
  - `test_base_converts_proportionally` → línea en `UoMRef(2, 100, Decimal("10"))` sin reglas → `price_gross == list_price_gross == 10000`.
  - `test_uom_override_is_base_with_source` → `uom_base_overrides={2: Decimal("9000")}`, línea en uom 2 → `(9000, 9000, None, "UOM_PRICE")`.
  - `test_incompatible_uom_raises` → `UoMRef(3, 200, Decimal("1"))` → `pytest.raises(IncompatibleUoM)`.
  - `test_dates_and_inactive_filter` → regla con `end_date` = ayer, otra `active=False`, otra con `start_date` = mañana → base.
  - `test_ties_resolved_by_start_date_then_id` → dos reglas iguales en todo; la de `start_date` más reciente gana; si ambas tienen `start_date=None`, gana la de mayor id.
  - `test_no_base_uom_returns_list` → `base_uom=None` → `(1000, 1000, None, "LIST")`, aunque haya reglas.
- [ ] **Step 2: Correr y verificar que fallan**: `venv/bin/python -m pytest inventory/tests/test_pricing_engine.py -q` → error de import (`inventory.pricing_engine`).
- [ ] **Step 3: Implementar** `pricing_engine.py` con las firmas de **Interfaces** y el algoritmo de arriba. Mover `PriceResolution` y reimportarlo en `services.py`.
- [ ] **Step 4: Correr** `venv/bin/python -m pytest inventory/tests/test_pricing_engine.py inventory/tests/test_pricing_resolution.py -q` → todos PASS (los existentes siguen pasando, porque `services.py` todavía no usa el motor). Luego `venv/bin/ruff check inventory/pricing_engine.py inventory/tests/test_pricing_engine.py` → limpio.
- [ ] **Step 5: Commit** `feat(pricing): motor puro resolve_price con desempate determinista (#276)`.

---

### Task 3: Carga en bloque y los dos puntos de entrada sobre el motor

**Files:**
- Create: `backend/inventory/pricing_inputs.py`
- Modify: `backend/inventory/services.py`: `PricingService.resolve_product_price` y `ProductService.bulk_annotate_pricing` (líneas ~805-948 y ~1610-1800) quedan como envoltorios y se borra la lógica duplicada.
- Create: `backend/inventory/tests/test_pricing_parity.py`

**Interfaces:**
- Consumes: `PricingContext`, `UoMRef`, `resolve_price`, `PriceResolution` (tarea 2).
- Produces:

```python
def uom_ref(uom: UoM | None) -> UoMRef | None
def load_pricing_inputs(products: Sequence[Product], on_date: date) -> dict[int, tuple[PricingContext, list[PricingRule]]]
```

`load_pricing_inputs` hace como máximo 3 queries, sin importar cuántos productos reciba:
- las plantillas faltantes (`in_bulk`);
- las reglas, con `Q(active=True) & fechas & (Q(product_id__in=ids ∪ parent_ids) | Q(category_id__in=cat_ids))`, que corrige el bug del `|=` que se saltaba activo y fecha;
- los `ProductUoMPrice` de `ids ∪ parent_ids`.

Por producto arma el contexto:
- `base_gross` = `variant_sale_price(p, template, mult).gross` si es variante, o `p.sale_price_gross or gross_from_net(p.sale_price, mult)`;
- `surcharge_gross` = `p.price_surcharge_gross or 0` solo si `price_inheritance_mode == "SURCHARGE"`;
- `inherits_template_rules` = variante con modo `INHERIT` o `SURCHARGE`;
- `uom_base_overrides`: primero los `ProductUoMPrice` propios y, para las uom que falten en una variante, los de la plantilla.

Requiere `p.uom` cargado (`select_related("uom")`) o lo carga en la misma query de plantillas.

`resolve_product_price(product, quantity, date=None, uom=None)` conserva su firma: `ctx, rules = load_pricing_inputs([product], date)[product.id]`; si `IncompatibleUoM`, la propaga como `django.core.exceptions.ValidationError` con el mensaje de `UoMService.convert_quantity`.
`bulk_annotate_pricing(products)` conserva su contrato: asigna `annotated_effective_price` (bruto) y `annotated_effective_price_net` (`net_from_gross`), usando `resolve_price(ctx, rules, Decimal("1"), ctx.base_uom, hoy, mult)`.

- [ ] **Step 1: Escribir los tests de paridad que fallan** en `test_pricing_parity.py` (con `db`). Un helper `_both(product)` devuelve `(PricingService.resolve_product_price(p, Decimal("1"), uom=p.uom).price_gross, anotado)`, donde `anotado` sale de `ProductService.bulk_annotate_pricing([p_recargado])` sobre un queryset con `select_related("uom")`. Casos, todos con `assert linea == listado == esperado`:
  - `test_parity_plain_product` (sin reglas → 1190 con `sale_price_gross=1190`).
  - `test_parity_category_rule` (regla de categoría FIXED 900, GE 1 → 900).
  - `test_parity_inherit_variant_uses_template_rule` (plantilla 1190, regla FIXED 900 de la plantilla, variante INHERIT → 900).
  - `test_parity_override_variant_ignores_template_rule` (variante OVERRIDE con `sale_price_gross=1500` y la misma regla → 1500; **hoy el listado da 900**).
  - `test_parity_inactive_template_rule_ignored` (regla de plantilla `active=False`, variante INHERIT → 1190; **hoy el listado la aplica**).
  - `test_parity_surcharge_variant` (plantilla con regla FIXED 900, recargo 100 → 1000).
  - `test_parity_variant_template_not_in_list` (anotar solo la variante, sin la plantilla en la lista → mismo valor que la línea).
  - `test_bulk_query_count_is_constant`: con `django_assert_num_queries`, anotar 2 productos y luego 6 (mezcla de simples y variantes) da el mismo número de queries.
  - `test_product_without_uom_returns_list_price` (Review Focus 5): `Product.objects.filter(pk=…).update(uom=None)`; la línea con `uom=None` devuelve `source == "LIST"` y el bruto de lista aunque exista una regla FIXED de producto GE 1.
- [ ] **Step 2: Correr y verificar** `venv/bin/python -m pytest inventory/tests/test_pricing_parity.py -q` → fallan como mínimo `override_variant_ignores_template_rule` e `inactive_template_rule_ignored`.
- [ ] **Step 3: Implementar** `pricing_inputs.py` y reescribir los dos puntos de entrada según **Interfaces**. Borrar de `services.py` el cuerpo viejo de ambos y la lógica de SURCHARGE repetida. `resolve_variant_price` y `variant_sale_price` se quedan, porque los usan serializers y `pricing_inputs`.
- [ ] **Step 4: Correr la suite afectada**: `venv/bin/python -m pytest inventory/tests/test_pricing_parity.py inventory/tests/test_pricing_resolution.py inventory/tests/test_pricing_engine.py inventory/tests/test_sale_price_authority*.py inventory/tests/test_gross_authority_end_to_end.py inventory/tests/test_product_list_card_fields.py sales/tests/test_sale_line_pricing_provenance.py -q` → todo PASS. Si falla un test existente porque fijaba el comportamiento viejo (conversión de cantidad a la unidad de la regla, o reglas de plantilla en OVERRIDE), actualizarlo al comportamiento del spec y dejar una línea en el mensaje de commit que nombre el test y el porqué.
- [ ] **Step 5: Commit** `refactor(pricing): línea y listado usan el mismo motor; corrige reglas de plantilla inactivas en listados (#276)`.

---

### Task 4: Endpoint ante unidades incompatibles y verificación final

**Files:**
- Modify: `backend/inventory/services.py`: `PricingService.get_effective_sale_price`.
- `backend/sales/pricing_views.py`: sin cambios esperados (ya devuelve 400 ante cualquier excepción).
- Test: `backend/sales/tests/test_effective_sale_price_endpoint.py` (crear).

**Interfaces:**
- Consumes: `resolve_product_price`, que lanza `ValidationError` ante `IncompatibleUoM` (tarea 3).

- [ ] **Step 1: Escribir los tests que fallan** con `APIClient` autenticado como superusuario (fixture como en `inventory/tests/test_pricing_rule_deactivate.py` en la rama `fix/pricing-rule-deactivate`, o `create_superuser` directo):
  - `test_incompatible_uom_returns_400`: producto en "Unidad" (categoría Unit), `GET /api/sales/pricing/effective-sale-price/?product_id=…&quantity=1&uom_id=<kg de categoría Peso>` → `status_code == 400`; el cuerpo contiene "categoría".
  - `test_effective_price_uses_engine`: producto 1190 con regla FIXED 900 GE 10 → con `quantity=10` → `price_gross == 900.0` y `price_net == 756.0`.
- [ ] **Step 2: Correr y verificar que falla** `test_incompatible_uom_returns_400` (hoy devuelve 200 con el precio sin convertir).
- [ ] **Step 3: Implementar**: `get_effective_sale_price` deja propagar la `ValidationError`. La vista ya traduce cualquier excepción a 400 (`except Exception`), así que no debería requerir cambios. Si el test pasa sin tocarla, no se toca.
- [ ] **Step 4: Verificación completa**: `venv/bin/python -m pytest inventory sales billing core/tests/test_vat_arithmetic_gate.py -q` → todo PASS. Además `venv/bin/ruff check inventory/pricing_engine.py inventory/pricing_inputs.py inventory/services.py sales/pricing_views.py` no reporta errores nuevos; los E402 de `inventory/serializers.py` son previos y no se tocan.
- [ ] **Step 5: Commit** `fix(pricing): effective-sale-price responde 400 ante unidades incompatibles (#276)`.

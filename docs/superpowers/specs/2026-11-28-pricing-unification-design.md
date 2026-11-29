# Unificación del precio de venta en reglas de precio

**Fecha:** 2026-11-28 · **Issue:** #276 · **Estado:** diseño aprobado pendiente → ADR

## Intención

Hoy el precio de venta de un producto se define en tres sitios: en `Product`, en `ProductUoMPrice` y en `PricingRule`. Cada sitio tiene su propia pantalla y guarda en un momento distinto, y el sistema resuelve el precio con dos motores que duplican la lógica. Se busca:

1. **Un único lugar para definir el precio.** En el drawer de producto, al crear o al editar, se definen el precio base (fijo o abierto) y los ajustes en un solo tab, y todo se guarda con un solo submit.
2. **Un único modelo.** Todo precio de venta es una `PricingRule`. `Product` no guarda precios.
3. **Un único motor y un "quién manda" determinista.** Lo que muestra una tarjeta, lo que propone el POS y lo que registra la venta salen del mismo cálculo.
4. **Un historial con una sola fuente.** Cada `SaleLine` apunta a la regla que le puso el precio, también cuando es la base.

## Metas, no-metas, anti-metas

- **Metas:** las 4 anteriores; cumplir los criterios de aceptación del final.
- **No-metas:**
  - Listas de precios por cliente (#18).
  - Ajustes acumulables: gana uno, como hoy.
  - Precio base con vigencia o programado.
  - Simulador de precio con reglas sin guardar.
- **Anti-metas.** El trabajo fracasa, aunque funcione, si pasa cualquiera de estas cosas:
  - un producto vendible queda sin precio, o el POS cobra 0 sin avisar;
  - la tarjeta y el cobro muestran precios distintos;
  - cancelar el drawer deja reglas guardadas;
  - el listado de productos hace más queries por fila (ADR-0118).

## Restricciones

- **ADR-0151:** el bruto es la autoridad y el neto se deriva con `accounting/vat.py`. Esto se mantiene en todas las reglas.
- **deletion-policy:** `PricingRule` no se borra. Se desactiva con `active` y la API responde 405 al `DELETE`. Desde `fix/pricing-rule-deactivate` la UI ofrece Desactivar y Reactivar.
- **Invariantes globales de CLAUDE.md:** zero `any`, vistas de 20 líneas o menos, zero N+1, formularios con RHF + Zod en `schema.ts`, y entity-view para las colecciones.
- **No hay producción.** El dev server tiene 37 productos, 4 reglas (todas por producto, 2 FIXED y 2 PACKAGE_FIXED), 0 `ProductUoMPrice` y 2 variantes INHERIT. Por eso la migración puede ser un solo corte, sin compatibilidad hacia atrás ni espejo.
- Cambia contratos de capa 20 (`api-contracts.md`, entidad Product), así que **requiere un ADR** antes del código.

## Enfoques considerados

| | Enfoque | Trade-off |
|---|---|---|
| **1 (elegido)** | Unificación completa: `Product` sin precios, reglas en dos capas, un motor, un componente de UI, backend migrado en un solo corte | El más grande (~60 archivos), pero cumple las 4 intenciones. Sin producción, migrar es casi gratis |
| 2 | Solo unificar la UI y dejar el modelo como está | Barato, pero deja dos motores, dos historiales y el "quién manda" implícito |
| 3 | Primero la UI sobre el modelo actual y después el modelo | Entrega antes, pero el contrato del formulario se define dos veces |

El usuario eligió el 1. Se descartaron de la versión original del issue:
- **El espejo `Product.sale_price` durante la transición:** crea dos fuentes de verdad para proteger una producción que no existe.
- **Las dos APIs de escritura (`base_price` y `pricing`):** queda solo `pricing`.
- **Las bases extra por UoM:** se cubren con ajustes, ver §Modelo.
- **"Borrar si nunca se usó":** contradice deletion-policy.

## Decisiones

### Modelo

`PricingRule` gana dos campos:

- `layer`: `BASE` | `ADJUSTMENT`
- `base_mode` (solo si `layer=BASE`, null en ajustes): `FIXED` | `OPEN` | `SURCHARGE`

| Modo | Significado | Valor |
|---|---|---|
| `FIXED` | Precio de lista fijo | `fixed_price_gross` (el neto se deriva) |
| `OPEN` | El precio se ingresa en la venta (hoy `is_dynamic_pricing`) | sin valor |
| `SURCHARGE` | Solo variantes: base de la plantilla más un recargo | `fixed_price_gross` = recargo bruto |

**La unidad de una regla** (`uom`) define a la vez la condición y la unidad del precio. Una regla solo es candidata si la línea se vende en esa unidad. Una regla sin `uom` solo aplica a líneas en la unidad de la base. Esto corrige un caso actual en el que una regla "Rollo ≥ 1 → $X" aplica al vender 100 metros y cobra $X por metro. Un precio por otra unidad se modela como un `ADJUSTMENT` FIXED con esa `uom` y `min_quantity` 0 (operador GE).

**La unidad de la base es siempre `Product.uom`**, la unidad base de stock, que es la que el motor ya usa hoy. *(Decisión de diseño.)* `sale_uom` está marcado DEPRECATED en el modelo a favor de `allowed_sale_uoms`, así que no se revive. El selector "Unidad Base de Venta" sale del tab Precios. La `uom` de la regla BASE se fija a `Product.uom` en el servicio y no se edita.

**Se eliminan:**
- de `Product`: `sale_price`, `sale_price_gross`, `is_dynamic_pricing`, `price_inheritance_mode`, `price_surcharge` y `price_surcharge_gross`;
- el modelo `ProductUoMPrice` con su viewset y su ruta;
- en `SaleLine.PriceSource`, el valor `UOM_PRICE`.

### Invariantes

| # | Regla | Dónde |
|---|---|---|
| I1 | BASE ⇒ `product` no nulo, `category` nulo, `start_date`/`end_date` nulos, sin condición de cantidad (`operator=GE`, `min_quantity=0`) | `CheckConstraint` + servicio |
| I2 | A lo sumo una BASE activa por producto | `UniqueConstraint(fields=["product"], condition=Q(layer="BASE", active=True))` |
| I3 | `can_be_sold=True` (y no suscripción) ⇒ el producto tiene BASE activa, o es una variante cuya plantilla la tiene | `ProductService` al guardar; no se puede desactivar la última BASE de un vendible |
| I4 | Un producto con BASE `OPEN` no tiene ajustes activos | servicio (reemplaza la validación actual de `is_dynamic_pricing`) |
| I5 | `SURCHARGE` solo en variantes con plantilla | servicio |
| I6 | El bruto es la autoridad (ADR-0151) | `PricingRule.save()` actual |
| I7 | BASE `FIXED` ⇒ `fixed_price_gross > 0`. Un precio gratuito o a definir es `OPEN`; un regalo puntual es precio MANUAL en la venta *(decisión de diseño)* | `CheckConstraint` + servicio |

Las suscripciones (`product_type=SUBSCRIPTION`) quedan fuera: su precio vive en `Subscription.amount` y hoy el tab Precios está oculto para ellas.

### Resolución ("quién manda")

Una función pura en `inventory/pricing_engine.py`:

```
resolve_price(product_ctx, rules, qty, uom, on_date) -> PriceResolution(price_gross, list_price_gross, rule, source)
```

No consulta la BD. Recibe el contexto del producto y las reglas candidatas ya cargadas. La usan tanto `PricingService.resolve_product_price` (una línea, hace 1 o 2 queries para cargar) como la anotación de listados (precarga en bloque). `bulk_annotate_pricing` deja de tener lógica propia.

1. **Base:**
   - si el producto tiene BASE propia, se usa esa;
   - si es una variante sin BASE propia, hereda la de la plantilla;
   - si la BASE de la variante es `SURCHARGE`, el precio es la base de la plantilla más el recargo.

   Si la línea se vende en otra unidad de la misma categoría, el precio se convierte proporcionalmente desde la unidad de la base. Esa conversión es la lista (`list_price_gross`).
2. **Base `OPEN`:** se devuelve `source=OPEN` y `price_gross=None`. Quien consulta (POS, formulario de venta) pide el precio al usuario. Nunca se devuelve 0.
3. **Sin base** (vendible mal configurado, que I3 debería impedir): se lanza `PricingService.NoBasePrice`. El endpoint responde 409 con un mensaje claro.
4. **Ajuste:** los candidatos se filtran por activo, fecha, unidad (ver §Modelo) y condición de cantidad. Son candidatos los del producto, los de su categoría y, en variantes `INHERIT` o `SURCHARGE`, los de la plantilla. Las variantes con BASE `FIXED` propia (hoy OVERRIDE) **no** heredan los ajustes de la plantilla; así funciona hoy el motor de línea (`services.py:834`). Orden de desempate:
   1. **alcance:** producto > plantilla > categoría;
   2. `priority` descendente;
   3. **la condición más estrecha:** mayor cota inferior de cantidad, con `GE`/`GT`/`EQ`/`BT` por `min_quantity`, y `LE`/`LT` considerados como cota 0;
   4. `start_date` más reciente (null al final);
   5. `id` descendente.

   **Gana el primero.** Así, unos escalones "≥ 5" y "≥ 10" funcionan sin tocar prioridades, y una promo con fecha se impone subiéndole la prioridad. *(Decisión de diseño: evita forzar prioridades en el patrón de escalones, que es el que se usa hoy.)* Efecto del ajuste ganador:
   - FIXED: reemplaza el precio unitario;
   - PACKAGE_FIXED: el total dividido por la cantidad;
   - DISCOUNT_PERCENTAGE: se aplica sobre la base en la unidad de la línea.

   En variantes `SURCHARGE`, un FIXED o PACKAGE_FIXED de la plantilla suma el recargo al resultado, como hoy (`services.py:897-929`). Un descuento % se aplica sobre la base de la variante (plantilla + recargo).
5. **Al escribir:** responde 400, indicando la otra regla, solo si dos ajustes activos del mismo alcance quedan **indistinguibles** en la resolución: misma prioridad, misma unidad, misma condición de cantidad y fechas que se solapan. Los escalones con distinta cota no se consideran solape.

`source` ∈ `BASE | RULE | OPEN | MANUAL` (MANUAL solo lo pone la venta). En `SaleLine`, `LIST` se renombra `BASE` con una migración de datos, y `pricing_rule` queda poblado también cuando gana la base.

### API

- **Lectura de `Product`** (lista y detalle), todos de solo lectura:
  - `list_price_gross`, `list_price_net`: la base resuelta por herencia, anotada en la query: `Subquery` de la BASE propia; si es `SURCHARGE`, base de la plantilla + recargo con `Case`/`When`; si no hay propia, `Coalesce` con la de la plantilla. Sin N+1. El neto se deriva con la misma regla de `vat.py`; si en SQL no es exacto, la anotación entrega el bruto y el serializer deriva el neto en Python con `net_from_gross` (es una operación aritmética, no una query);
  - `price_mode`: `FIXED | OPEN | SURCHARGE | INHERIT`;
  - `effective_price` y `effective_price_net`: precio con ajustes para cantidad 1 en la unidad de la base;
  - `pricing`, solo en el detalle: la estructura de escritura de abajo, más `inherited_adjustments` en solo lectura (reglas de categoría y, en variantes, de la plantilla).
- **Escritura de `Product`**: `pricing` es JSON dentro del multipart, como hoy `uom_prices`. Lo parsea `ProductValidator.parse_request_data`. Forma:

  ```json
  {
    "base": {"id": 12, "mode": "FIXED", "gross": 1450, "uom": 3},
    "adjustments": [
      {"id": 40, "name": "Mayorista", "uom": 3, "operator": "GE", "min_quantity": 10,
       "rule_type": "FIXED", "fixed_price_gross": 1200, "priority": 0, "active": true},
      {"name": "Promo dic", "rule_type": "DISCOUNT_PERCENTAGE", "discount_percentage": 10,
       "start_date": "2026-12-01", "end_date": "2026-12-31"}
    ]
  }
  ```

  - `ProductService` hace un **upsert por diferencia** dentro de la misma `@transaction.atomic` que el producto: las reglas con `id` se actualizan, las sin `id` se crean, y las reglas del producto que no vienen se **desactivan** (nunca se borran).
  - Valida I1 a I5 y los solapes. Los errores salen con ruta: `pricing.base.gross`, `pricing.adjustments.1.min_quantity`.
  - Si `pricing` no viene en un PATCH, las reglas no se tocan.
  - Ya no se aceptan `sale_price*`, `is_dynamic_pricing`, `price_inheritance_mode`, `price_surcharge*` ni `uom_prices`.
- **Variantes:** `pricing.base` con `mode` ∈ `INHERIT | FIXED | SURCHARGE`. Cuando la plantilla edita sus variantes en línea (`variant_updates`, `BulkVariantEditForm`), cada elemento lleva `pricing.base` con la misma forma, que reemplaza a `sale_price*`, `price_inheritance_mode` y `price_surcharge*`. Los errores salen como `variant_updates.{i}.pricing.base.gross`. `INHERIT` desactiva la BASE propia si la hay. Los ajustes no se aceptan en variantes (400); se gestionan en la plantilla.
- **`/inventory/pricing-rules/`:** se mantiene para el listado global y para las reglas de categoría. Expone `layer` y `base_mode`. Crear o editar una BASE por esta ruta responde 400: las bases solo se escriben vía `Product.pricing`.
- **`GET /sales/pricing/effective-sale-price/`:** misma forma, más `rule_id`, `source` y `price_gross: null` si `OPEN`.

### UI: `ProductPriceEditor`

Reemplaza a `ProductPricingSection` + `ProductPricingTab` dentro del tab "Precios" de `ProductDrawer`. Forma parte del mismo formulario RHF del producto (`useFieldArray` para los ajustes). Funciona en alta y en edición y se guarda con "Crear producto" o "Guardar cambios".

```
Precio base                                        [ Fijo | Abierto ]
  Bruto [ 1.450 ]   Neto 1.218   IVA 19% 232     Unidad [ Unidad ▾ ]
────────────────────────────────────────────────────────────────────
Ajustes                                                  [+ Ajuste]
  ▸ Mayorista       Unidad ≥ 10    Precio fijo $1.200   Siempre     Activa
  ▾ Promo diciembre                −10 %                1–31 dic    Programada
      Nombre [..]  Unidad [..]  Condición [≥ ▾][  ]  Tipo [..]  Valor [..]
      Desde [..]  Hasta [..]  Prioridad [..]                   [Desactivar]
  ◦ Categoría «Papelería»  ≥ 100   −5 %     heredada · solo lectura  ↗
```

- **Precio base:** el selector `Fijo | Abierto` reemplaza el switch "Precio Dinámico". En `Abierto` se ocultan los ajustes y se explica que el precio se pide en la venta. Si el formulario tiene ajustes y el usuario pasa a Abierto, se le confirma que se van a desactivar.
- **Ajustes:** `FormLineItemsTable` con filas expandibles en el mismo lugar. Los campos de la regla se extraen de `PricingRuleDrawer` a `PricingRuleFields`, que usan tanto el expander como el drawer. Una fila desactivada se ve atenuada y tiene la acción "Reactivar". No hay acción de borrar.
- **Heredadas:** las reglas de categoría (y de la plantilla, en una variante) se ven en solo lectura con enlace `openEntity("inventory.pricingrule", id)`.
- **No hay drawer anidado.** `PricingRuleDrawer` se mueve de `features/sales` a `features/inventory` y queda para el listado global (`PricingRuleClientView`), las reglas de categoría y el deep link `?selected=`. Solo se usa con `layer=ADJUSTMENT`.
- **Schema (`schema.ts`):** `pricing` con `base` como `discriminatedUnion("mode")` y `adjustments` como arreglo. Un `superRefine` exige `base` si `can_be_sold`. Salen los campos viejos.
- **Errores del backend:** se mapean a la fila por ruta. Hay que verificar si el mapeo actual de errores del API a RHF soporta rutas anidadas; si no, se extiende ahí y no en el componente.
- **Variantes** (`VariantQuickEditForm`, `BulkVariantEditForm`): siguen en su propio flujo, con el selector `Hereda | Propio | Recargo` que escribe `pricing.base`. Muestran en solo lectura los ajustes de la plantilla que aplican.

### Otros consumidores

| Consumidor | Cambio |
|---|---|
| POS `useProducts` / tarjetas / `ProductSelector` / `VariantSelectorModal` / `productCardModel` | Leen `list_price_gross`, `effective_price` y `price_mode` |
| POS `useCart` | Se elimina el fallback a `product.sale_price` cuando falla `effective-sale-price`; el error se muestra y no se agrega la línea |
| POS `CartItem`, `validation.ts` | `is_dynamic_pricing` se reemplaza por `price_mode === "OPEN"` |
| `sales/services._resolve_price_provenance` | Usa `source`/`rule` nuevos; `pricing_rule` siempre poblado salvo MANUAL/OPEN |
| `sales/return_services` (devolución sin línea origen) | `resolve_price` a la fecha de la devolución |
| `inventory/tasks.check_product_margin_task` | Base FIXED resuelta; omite OPEN |
| `inventory/signals` (`_old_sale_price`) | Se elimina; el chequeo de margen se dispara con un `post_save` de `PricingRule` BASE |
| `pricing_selector._list_price_changes` | Lee solo el historial de la BASE (ver la migración, paso 2: el historial previo se traspasa) |
| `sales_impact_selector.rule_windows` | Excluye `layer=BASE`, o la marca como base |
| `product_analytics` (histograma por precio) | Agrupa sobre `list_price_net` anotado |
| `sourcing_selector` (`bom__product__sale_price`) | Subquery a la BASE |
| Orden por `sale_price` en `ProductViewSet` | Se ordena por la anotación `list_price_net` |
| `generate_variants` (copia `sale_price` del template) | Las variantes nuevas nacen en INHERIT, sin BASE propia |
| `setup_demo_data`, `admin.py`, `price_rederivation`/`audit_sale_prices` | Se adaptan a la BASE |
| `ProductionSelectionStep` (muestra `sale_price`) | `list_price_gross` |

### Migración (un solo corte)

1. Esquema: `layer` (por defecto `ADJUSTMENT`) y `base_mode`.
2. Datos, por cada producto vendible:
   - BASE `FIXED` desde `sale_price_gross`, o `OPEN` si `is_dynamic_pricing`, con `uom = sale_uom or uom`;
   - variantes `OVERRIDE` → BASE `FIXED` propia; `SURCHARGE` → BASE `SURCHARGE`; `INHERIT` → nada;
   - cada `ProductUoMPrice` → `ADJUSTMENT` FIXED con su `uom` (hoy no hay ninguno);
   - `SaleLine.price_source`: `LIST` → `BASE`.

   Un producto vendible no dinámico con bruto 0 no puede ser BASE FIXED (I7), así que se migra a `OPEN` y se lista en la salida para revisarlo. Hoy el único vendible con bruto 0 ya es dinámico. No se inventan precios.
   - **Historial:** al quitar `sale_price` de `Product`, simple_history también lo quita de `HistoricalProduct`. Antes de borrar la columna, la migración crea un registro histórico de la BASE por cada cambio de `sale_price_gross` en `HistoricalProduct`, conservando `history_date` y `history_user`. Así `_list_price_changes` tiene una sola fuente. *(Decisión de diseño: hoy se pierde muy poco, pero el issue nombró el historial como objetivo.)*
   - **Reglas existentes:** se migran tal cual. Las 4 del dev server son escalones "≤ N / ≥ N+1" que no se solapan; una tiene `uom` nula y queda en la unidad de la base, que es la misma Hoja.
3. Constraints I1 e I2.
4. Se eliminan las columnas de `Product` y el modelo `ProductUoMPrice`.

### Guardia

Un test `ci_gate` (estilo `test_vat_arithmetic_gate.py`) busca **accesos a campo**, no subcadenas: regex `\bsale_price(_gross)?\b` como atributo o clave (`.sale_price`, `"sale_price"`, `sale_price=`, `sale_price:`), más `is_dynamic_pricing`, `price_inheritance_mode`, `price_surcharge` y `uom_prices`. No marca nombres que se quedan, como `sale_price_from_gross`, `variant_sale_price`, `effective_sale_price` o `audit_sale_prices`. Excluye las migraciones. La allowlist solo puede achicarse y termina vacía.

## Fases (PRs)

1. **ADR** (contrato, invariantes, resolución) más la actualización de ADR-0151, `api-contracts.md`, `data-flow.md` y `deletion-policy.md`.
2. **Motor puro** `resolve_price` sobre el modelo actual, usado por la línea y por los listados, con tests de paridad. No cambia el comportamiento, salvo el desempate determinista, la regla de unidad y un bug que se corrige: en `bulk_annotate_pricing` (`services.py:1638`), el `rule_filter |= Q(product_id__in=parent_ids)` se salta los filtros de activo y fecha, así que en los listados se aplican reglas de plantilla inactivas o vencidas, y además se aplican a variantes OVERRIDE.
3. **Backend en un solo corte:** migración, invariantes, `Product.pricing`, los consumidores de backend de la tabla y la guardia (en modo allowlist para el frontend).
4. **Frontend del producto:** `ProductPriceEditor`, `PricingRuleFields`, el traslado de `PricingRuleDrawer` y las variantes.
5. **Frontend de consumidores:** POS, selectores, tarjetas y tipos. Se vacía la allowlist del frontend.

Entre la fase 3 y la 5, el frontend del dev server queda roto en lo que lee `sale_price*`. Se acepta porque no hay producción. Si molesta, se pueden mergear 3, 4 y 5 juntas.

## Criterios de aceptación

- [ ] `Product` no tiene columnas de precio de venta y `ProductUoMPrice` no existe.
- [ ] No se puede guardar un producto vendible sin BASE activa, ni desactivar su última BASE.
- [ ] Línea, listado, POS y tarjeta dan el mismo precio para el mismo producto, cantidad, unidad y fecha (test de paridad).
- [ ] Una regla con unidad solo aplica a líneas vendidas en esa unidad.
- [ ] En el drawer de producto, al crear y al editar, se definen la base (fija o abierta) y los ajustes en un solo tab, con un submit atómico. Cancelar no deja reglas guardadas. No se abre ningún drawer anidado.
- [ ] Toda `SaleLine` nueva tiene `pricing_rule`, salvo MANUAL/OPEN.
- [ ] Un producto `OPEN` nunca devuelve precio 0 desde el motor.
- [ ] El listado de productos no aumenta su conteo de queries.
- [ ] Pasan type-check, lint, vitest y pytest de `inventory`, `sales` y `billing`.

## Queda al criterio del constructor

- Nombres internos, la estructura de archivos de `pricing_engine.py` y cómo se precarga el contexto.
- El diseño visual fino del expander, siguiendo DESIGN.md y los contratos de la familia de cards y tablas.
- Si el mapeo de errores anidados requiere tocar un helper compartido (en ese caso, por el playbook correspondiente).
- El orden exacto de los commits dentro de cada fase.

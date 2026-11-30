---
id: 0163
title: El precio de venta es una regla de precio (base obligatoria + ajustes); un solo motor resuelve el precio
status: Accepted
date: 2026-11-28
author: backend-team + frontend-team
---

# 0163 — Precio de venta como reglas de precio

**Relacionado:** issue #276; ADR-0151 (el bruto es la autoridad; este ADR cambia **dónde** vive el bruto autoritativo); ADR-0145 (procedencia del precio en `SaleLine`); ADR-0118 (zero N+1); [deletion-policy](../../20-contracts/deletion-policy.md) (`PricingRule` no se borra); spec [`2026-11-28-pricing-unification-design.md`](../../superpowers/specs/2026-11-28-pricing-unification-design.md).

## Contexto

El precio de venta de un producto vive hoy en tres sitios: `Product` (`sale_price`, `sale_price_gross`, `is_dynamic_pricing`, `price_inheritance_mode`, `price_surcharge*`), `ProductUoMPrice` y `PricingRule`. Para resolverlo hay **dos motores** que duplican la lógica: `PricingService.resolve_product_price` (para una línea de venta) y `ProductService.bulk_annotate_pricing` (para los listados), y ya divergen:

- el listado aplica reglas de la plantilla inactivas o vencidas, porque un `|=` se salta los filtros;
- el listado aplica reglas de la plantilla a variantes con precio propio, y la línea no.

Además, "quién manda" es implícito: gana la primera regla por `-priority` y los empates se resuelven por el orden en que la BD devuelve las filas. Una regla con unidad convierte la cantidad de la línea a su unidad, así que una regla "Rollo ≥ 1 → $X" se cumple también en una línea de 100 metros y cobra $X por metro.

En la UI, el tab "Precios" del producto son tres piezas que guardan en momentos distintos: el precio con el producto, las reglas al instante en un drawer anidado y los precios por unidad sin editor. Cancelar el producto no deshace las reglas.

## Decisión

1. **Todo precio de venta es una `PricingRule`.** Las reglas tienen dos capas, `layer = BASE | ADJUSTMENT`. La BASE tiene `base_mode = FIXED | OPEN | SURCHARGE`:
   - `OPEN` reemplaza a `is_dynamic_pricing`;
   - `SURCHARGE` es el recargo de una variante sobre la base de su plantilla.

   `Product` no guarda precios de venta: los expone en solo lectura (`list_price_gross`, `list_price_net`, `price_mode`) anotados en la query. `ProductUoMPrice` desaparece; un precio en otra unidad es un ajuste FIXED con esa unidad.
2. **Invariantes:**
   - I1: una BASE es de producto, sin fechas ni condición de cantidad.
   - I2: a lo sumo una BASE activa por producto (`UniqueConstraint` condicional).
   - I3: todo producto vendible (salvo suscripción) tiene BASE propia o heredada de su plantilla.
   - I4: una BASE `OPEN` no admite ajustes activos.
   - I5: `SURCHARGE` solo en variantes.
   - I6: el bruto manda (ADR-0151).
   - I7: una BASE `FIXED` tiene bruto > 0.
3. **La unidad de la base es `Product.uom`.** Una regla con `uom` solo es candidata en líneas vendidas en esa unidad; una sin `uom`, solo en la unidad base. La base se convierte proporcionalmente (`ratio`) a la unidad de la línea.
4. **Un solo motor.** `inventory/pricing_engine.resolve_price` es una función pura, sin ORM, alimentada por un cargador en bloque. La usan la línea, el listado y el endpoint `effective-sale-price`. El ajuste ganador se elige por este orden:
   1. alcance: producto > plantilla > categoría;
   2. `priority` descendente;
   3. la condición de cantidad más estrecha (mayor cota inferior);
   4. `start_date` más reciente;
   5. `id`.

   Gana uno, no se acumulan. Las variantes con BASE propia no heredan ajustes de la plantilla; las que heredan o tienen recargo, sí. Dos ajustes indistinguibles (mismo alcance, prioridad, unidad, condición y fechas que se solapan) se rechazan al escribir.
5. **Una BASE `OPEN` no devuelve precio** (`price_gross = None`, `source = OPEN`): el POS lo pide. Un vendible sin base lanza un error explícito; nunca se cobra 0 en silencio.
6. **Un solo punto de edición.** `Product` acepta `pricing = {base, adjustments}` en la misma escritura atómica. Las reglas que no vienen se desactivan, nunca se borran. En la UI, un componente `ProductPriceEditor` dentro del formulario del producto reemplaza las tres piezas actuales. Las reglas de categoría siguen en su listado global.
7. **Procedencia.** `SaleLine.pricing_rule` queda poblado también cuando gana la base. `PriceSource.LIST` se renombra `BASE` y `UOM_PRICE` desaparece.

## Consecuencias

- **ADR-0151** sigue vigente en su regla (el bruto manda, `vat.py` convierte), pero sus campos autoritativos pasan a ser `PricingRule.fixed_price_gross` (en base y ajustes). `Product.sale_price_gross`, `ProductUoMPrice.price_gross` y `Product.price_surcharge_gross` se eliminan.
- **Cambia el contrato de `Product`** en `api-contracts.md`: salen `sale_price*`, `is_dynamic_pricing`, `price_inheritance_mode`, `price_surcharge*` y `uom_prices`, y entran `pricing`, `list_price_*` y `price_mode`. `PricingRule` gana `layer` y `base_mode`.
- **Cambios de comportamiento visibles:**
  - el precio base se convierte a la unidad de la línea (hoy no se convierte);
  - una regla deja de aplicar en unidades distintas de la suya;
  - los listados dejan de aplicar reglas de plantilla inactivas y de aplicarlas a variantes con precio propio;
  - una unidad incompatible responde 400 en `effective-sale-price`.
- **Historial:** la migración traspasa los cambios de `sale_price_gross` de `HistoricalProduct` al historial de la BASE antes de borrar la columna, así el historial de precios de lista tiene una sola fuente.
- **Migración en un solo corte**, sin espejo de transición: no hay producción y el volumen del dev server es mínimo (37 productos, 4 reglas).
- **Guardia de CI** (`ci_gate`) por accesos a campo (no por subcadena), con allowlist que solo se achica.
- **Decisiones de cierre (revisión de las fases 1-5):**
  - **Redondeo al peso en unidades menores que la base:** el unitario se redondea al peso (CLP), así que un cm de un Metro a $150 cobra $2 y 100 cm suman $200. Se mantiene: el spec pide redondeo del unitario y el caso es raro; antes se cobraba $150 por cm. La conversión proporcional del POS (Hoja → Resma = ×500) es el mismo mecanismo y es intencional.
  - **Un ajuste fijo o de paquete activo exige un precio mayor a 0** (400 por ambas vías de escritura) y el motor ignora un total ≤ 0: nunca se cobra 0 por una regla.
  - **La BASE normaliza su condición al guardarse** (`GE`, mínimo 0, sin máximo); la constraint I1 sigue en la BD.
  - **Las constraints de `PricingRule` usan literales** (`"BASE"`, `"FIXED"`): los `Q` de `Meta.constraints` no ven `PricingRule.Layer` (alcance de clase de Python).
  - **La migración 0041 importa `accounting.vat`** (código vivo) porque ADR-0151 exige que la aritmética de IVA viva solo ahí; si `vat.py` cambia de firma, hay que congelar una copia en la migración.
  - **Productos vendibles en 0 no dinámicos** migran a precio abierto (I7) y se listan en la salida de 0041, igual que los productos sin unidad base; ningún precio se inventa.
  - **La respuesta del alta y la edición de `Product` trae `pricing`** (la vista lo precarga), para que el formulario no dependa de un refetch.

## Alternativas descartadas

- **Unificar solo la UI** y dejar el modelo como está: barato, pero conserva dos motores, dos historiales y "quién manda" implícito.
- **Primero la UI sobre el modelo actual y después el modelo:** el contrato del formulario se define dos veces.
- **"Al menos una regla" como invariante:** una regla "≥ 10" no da precio para 1 unidad y una regla que vence deja al producto sin precio. Lo que hace falta es una base sin condiciones.
- **Base con vigencia o programada:** los precios cambian poco y se aplican el mismo día. Un alza se hace editando la base, y el historial la registra.
- **Ajustes acumulables:** se pospone; hoy gana uno.
- **Espejo `Product.sale_price` durante la transición:** crea dos fuentes de verdad para proteger una producción inexistente.
- **Reutilizar `sale_uom` como unidad de la base:** está marcado DEPRECATED a favor de `allowed_sale_uoms`.

## Implementación

1. Este ADR.
2. **Motor puro** (`pricing_engine.py`, `pricing_inputs.py`) sobre el modelo actual, con paridad línea/listado. *Hecho* (plan [`2026-11-28-pricing-engine-phase-1-2.md`](../../superpowers/plans/2026-11-28-pricing-engine-phase-1-2.md)).
3. **Backend en un solo corte:** `layer`/`base_mode`, migración de datos e historial, invariantes, `Product.pricing`, consumidores de backend y `ci_gate` (`core/tests/test_sale_price_fields_gate.py`). *Hecho* (plan [`2026-11-28-pricing-phase-3-backend-cut.md`](../../superpowers/plans/2026-11-28-pricing-phase-3-backend-cut.md)). El frontend sigue leyendo los campos viejos hasta las fases 4 y 5: la guardia los lista en `ALLOWED_FRONTEND` y solo puede achicarse.
4. **Frontend del producto:** `ProductPriceEditor` (base Fijo/Abierto y ajustes en el tab Precios, un solo submit), `PricingRuleFieldsSection` compartida por el editor y `PricingRuleDrawer` (que pasa a `features/inventory` y solo edita ajustes), variantes con Hereda/Propio/Recargo, y errores con ruta aplicados al formulario (`applyApiFieldErrors`). *Hecho* (plan [`2026-11-29-pricing-phase-4-product-frontend.md`](../../superpowers/plans/2026-11-29-pricing-phase-4-product-frontend.md)). Clonar LdM entre variantes queda deshabilitado: `variant_updates` solo lleva `id` + `pricing`. ADR-0164 une base y ajustes en una sola tabla y retira `PricingRuleDrawer` y la vista de reglas.
5. **Frontend de consumidores:** POS, selectores, tarjetas y tipos; se elimina el fallback del POS a `sale_price`. *Hecho* (plan [`2026-11-29-pricing-phase-5-consumers-and-deferred.md`](../../superpowers/plans/2026-11-29-pricing-phase-5-consumers-and-deferred.md)). Tarjetas y selectores leen `list_price_gross` / `effective_price` / `price_mode` («Precio abierto»); si `effective-sale-price` falla, el POS muestra el error y no agrega la línea; una línea de precio abierto conserva el precio ingresado. `ALLOWED_FRONTEND` quedó vacía y la guardia también marca declaraciones de tipo `campo?:`.

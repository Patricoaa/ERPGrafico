---
id: 0238
title: Nombre completo de las variantes y datos que toman de su plantilla
status: Accepted
date: 2026-12-23
author: core-team
---

# 0238 — Nombre completo de las variantes y datos que toman de su plantilla

Issue #851.

## Contexto

Una variante guardaba en `name` el nombre de su plantilla y en `variant_display_name` un texto que debía ser «Plantilla (atributos)». `Product.save()` lo calculaba al crear, antes de que existieran los atributos, así que quedaba «Plantilla (Variante)» y no se recalculaba. Consecuencias:

- dos variantes eran indistinguibles en el POS, y en ventas, facturas y OT, que leen `product.name`;
- renombrar la plantilla no llegaba a las variantes;
- `generate_variants` copiaba las etapas principales pero no su detalle, ni las unidades de venta permitidas;
- los datos de demostración creaban variantes a mano, con otras reglas que la app.

## Decisión

1. **`Product.name` de una variante es su nombre completo.** Los lectores actuales no cambian.
2. **`variant_display_name` guarda solo un nombre escrito a mano**; `NULL` significa automático: `Plantilla (Valor, Valor)`, con los valores en orden de id de atributo y un máximo de 255 caracteres.
3. **Se escribe solo `name`.** En una variante: ausente no cambia nada; vacío, igual al automático o igual al de la plantilla vuelve al automático; cualquier otro es personalizado. `variant_display_name` es de solo lectura en la API.
4. **El nombre automático se recalcula** al renombrar la plantilla o un valor de atributo, y al cambiar los atributos de la variante. El personalizado se respeta.
5. **Una sola vía de creación:** `ProductService.create_variant`, que usan `generate_variants` y `setup_demo_data`. Copia los datos compartidos (`VARIANT_SHARED_FIELDS`), las unidades permitidas y unos valores iniciales (`VARIANT_INITIAL_FIELDS`). `has_bom` no se copia: indica una LdM propia.

6. **Los datos compartidos se editan en la plantilla.** Al guardarla se igualan todas sus variantes. En una variante son de solo lectura: la API rechaza cambiarlos (reenviarlos igual vale) y la ficha los muestra bloqueados. Una diferencia puntual de etapas se ajusta en la línea de venta.
7. **Con movimientos de stock no se cambia la unidad ni el control de inventario.** Si una variante tiene movimientos y el cambio de la plantilla la afectaría, se rechaza todo el guardado. Una diferencia anterior no bloquea: esa variante conserva lo suyo.
8. **El tipo de una plantilla con variantes no cambia.**
9. **`can_be_sold` es propio de cada variante.** Llega desde la plantilla solo cuando la plantilla lo cambia; guardarla sin cambiarlo no reactiva una variante apagada.

La lógica vive en `inventory/variant_naming.py`, `inventory/variant_sharing.py` y `ProductService`; `Product.save()` ya no nombra variantes.

## Consecuencias

- La migración `0053` renombra las variantes existentes y conserva los nombres escritos a mano. No es reversible.
- Los documentos con descripción guardada no cambian; los que leen el nombre en vivo muestran el nuevo.
- Los análisis que agrupan por nombre (`sales/analytics.py`) separan variantes que antes sumaban juntas.
- Una variante de entrega inmediata nace sin LdM: se puede guardar, y no se puede vender hasta tenerla.

> **Enmienda (2026-12-25): más datos propios.** `variant_updates[i]` acepta también `can_be_sold`, `receiving_warehouse` y `preferred_supplier`, para editarlos desde la plantilla. Pasar una variante a «en venta» exige un precio base, propio o de la plantilla, como en `pricing`. La bodega debe estar activa solo al cambiarla: la que ya tiene puede haberse archivado después. No se filtra el proveedor por rol (todo contacto puede serlo).

> **Enmienda (2026-12-26): `parent_template` en el listado.** `ProductListSerializer` expone el id de la plantilla (`null` si no es variante), sin consultas nuevas. El carrito del POS lo usa para ofrecer «Cambiar variante».

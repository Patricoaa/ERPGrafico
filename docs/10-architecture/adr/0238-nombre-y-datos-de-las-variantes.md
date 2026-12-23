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

La lógica vive en `inventory/variant_naming.py` y en `ProductService`; `Product.save()` ya no nombra variantes.

## Consecuencias

- La migración `0053` renombra las variantes existentes y conserva los nombres escritos a mano. No es reversible.
- Los documentos con descripción guardada no cambian; los que leen el nombre en vivo muestran el nuevo.
- Los análisis que agrupan por nombre (`sales/analytics.py`) separan variantes que antes sumaban juntas.
- La propagación de los datos compartidos a variantes ya creadas y su bloqueo en la ficha quedan para una entrega posterior del mismo issue.

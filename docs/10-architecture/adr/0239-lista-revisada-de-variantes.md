---
id: 0239
title: Lista revisada de variantes y atributos comunes por plantilla
status: Accepted
date: 2026-12-23
author: core-team
---

# 0239 — Lista revisada de variantes y atributos comunes por plantilla

Issue #851. Continúa [ADR-0238](0238-nombre-y-datos-de-las-variantes.md).

## Contexto

`generate_variants` crea todas las combinaciones de los atributos elegidos. No permitía quitar las que no se venden, nombrarlas ni corregir un atributo, y aceptaba variantes con atributos distintos en una misma plantilla: «Tarjeta (Couché)» junto a «Tarjeta (Couché, Mate)». Con esa mezcla no se puede elegir una variante atributo por atributo.

## Decisión

1. **`POST products/{id}/save-variants/` recibe la lista ya revisada** y en una sola operación crea, corrige y restaura. Lo que no viene en la lista no cambia.
2. **Las variantes activas de una plantilla usan los mismos atributos**, con un valor por atributo y sin combinaciones repetidas. Se valida el conjunto final: agregar un atributo exige el valor de todas las activas, y dos variantes pueden intercambiar valores.
3. **Una combinación archivada se restaura, no se duplica.** Restaurar o editar una variante por separado pasa por las mismas reglas.
4. **Hasta 200 variantes por producto, archivadas incluidas**: es lo que cargan las listas. Antes el límite era de 500 por operación.
5. **Una plantilla con variantes activas no se archiva ni deja de serlo**, y una variante no puede tener variantes.
6. `generate_variants` se conserva con las mismas reglas. El alta acepta además `new_variants`, con la lista revisada.

La lógica vive en `inventory/variant_set.py` y `ProductService.save_variants`.

## Consecuencias

- Una plantilla que ya mezclaba atributos se corrige enviando el valor de todas sus variantes activas; hasta entonces no admite nuevas.
- Para archivar un producto con variantes hay que archivar antes sus variantes.
- Los códigos internos se asignan en bloque, sin releer los productos de la categoría por cada variante.

> **Enmienda (2026-12-24): un solo modal.** Crear, convertir, agregar, restaurar y corregir atributos ocurren en `VariantSetModal`, que envía una sola lista a `save-variants/`; la API no cambia. Las combinaciones se eligen con casillas: solo vienen marcadas las que llevan un valor recién elegido, de modo que las que ya faltaban, o la que deja libre una corrección, no se crean sin pedirlo. El nombre no pasa por el modal en las variantes existentes: se edita en su fila y se guarda con el producto.

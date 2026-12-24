---
id: 0241
title: Convertir un producto existente en uno con variantes
status: Accepted
date: 2026-12-23
author: core-team
---

# 0241 — Convertir un producto existente en uno con variantes

Issue #851. Continúa [ADR-0239](0239-lista-revisada-de-variantes.md) y [ADR-0240](0240-las-plantillas-no-se-usan-en-documentos.md).

## Contexto

Las variantes solo se podían elegir al crear un producto. Uno ya creado tenía que hacerse de nuevo y perdía su stock, sus códigos y su historial. La API sí dejaba marcar `has_variants` en un producto existente: quedaba como plantilla, con stock y ventas propios, y ya no se podía vender.

## Decisión

1. **El producto existente pasa a ser la primera variante de una plantilla nueva.** Conserva su registro: stock, SKU, código interno, códigos de barras, LdM, costo e historial no se mueven, y los documentos que lo usan siguen apuntando a él.
2. **A la plantilla sube lo que se define una sola vez:** los datos compartidos (ADR-0238), la imagen, la base y las reglas de precio vigentes, y los favoritos de cada usuario.
3. **El precio final no cambia.** Las reglas se copian a la plantilla y las del producto se desactivan, sin borrarse: las ventas ya hechas citan la regla con que se cobraron. El producto y sus variantes heredan.
4. **El costo no se copia** ni a la plantilla ni a las variantes nuevas: es de quien tiene el stock.
5. **`POST products/{id}/convert-to-variants/`** recibe la lista revisada de `save-variants/`, donde la primera fila es el producto. Convertir y crear las demás es una sola operación, todo o nada, con `Idempotency-Key`.
6. **`has_variants` no se activa editando un producto existente**: responde `400`.
7. **La popularidad de una plantilla es la suma de sus variantes** en el orden «más vendidos».

La lógica vive en `inventory/variant_conversion.py`.

## Alternativas

- **Que el producto fuera la plantilla** y crear una variante con su stock: obligaba a mover stock, ventas, compras y OT a otro registro.
- **Mover las reglas de precio en vez de copiarlas:** las ventas antiguas citarían una regla de otro producto.

## Consecuencias

- No se deshace con un botón. La interfaz muestra un resumen antes de convertir.
- El producto cambia de nombre, salvo que se escriba otro: «Tarjeta» pasa a «Tarjeta (Couché)». La descripción guardada en los documentos no cambia; donde se lee el nombre en vivo aparece el nuevo.
- La evolución del precio de la variante, que ahora hereda, empieza en la fecha de conversión.
- Las variantes nuevas nacen sin LdM: se copia desde la primera en la pestaña Fabricación.

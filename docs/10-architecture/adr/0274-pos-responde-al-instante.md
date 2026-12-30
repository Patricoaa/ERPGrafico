---
id: 0274
title: El POS responde al instante y confirma en segundo plano
status: Proposed
date: 2026-12-30
author: core-team
---

# 0274 — El POS responde al instante y confirma en segundo plano

Amplía la fase 2 del [ADR-0237](0237-productos-equivalentes-en-ldm.md) (`validate-cart`) y mantiene la regla del [ADR-0163](0163-precio-de-venta-como-reglas.md): el precio que se cobra lo da el servidor.

## Contexto

Mediciones en staging con 32 productos y en PostgreSQL local, antes del cambio:

- **Agregar un producto tardaba entre 455 y 670 ms.** La línea esperaba dos peticiones en serie: stock y precio. Cinco toques seguidos tardaban 2,5 s.
- **El cobro hacía 72 consultas por línea** (464 con una línea y 1.184 con once).
- **Cada autoguardado volvía a pedir la lista de productos**, y la lista descontaba lo que reservaba el propio borrador.
- **La apertura esperaba 300 ms fijos** y pedía la sesión después de los productos.
- **La lista ignoraba `fields`** y se cortaba en 200 productos.
- **`validate-cart` contaba el borrador propio como reserva ajena:** con 10 unidades y 6 ya guardadas en el carrito, la séptima se rechazaba.

## Decisión

1. **Carrito optimista.** Agregar o cambiar una cantidad se ve al instante, con el precio del catálogo o el que ya tenía la línea. `useCartSync` lo confirma en segundo plano y junta en una petición los cambios hechos durante la anterior.
2. **El servidor manda.** Si rechaza un cambio, la línea vuelve a su última cantidad confirmada, o se quita si era nueva. Sin confirmar no se cobra, no se autoguarda ni se pasa el carrito a otro equipo.
3. **Los cambios de unidad y de variante esperan al servidor**, de a uno y sobre el carrito ya confirmado.
4. **`validate-cart` devuelve también el precio** de las líneas con `with_price`, con el motor de `effective-sale-price`, y recibe `draft_id` para no contar el borrador del propio carrito. Ambos son opcionales.
5. **`GET /inventory/products/?fields=`** devuelve solo lo pedido, siempre con `id`, y no calcula las anotaciones que nadie lee. Sin `fields`, la respuesta no cambia.
6. **La grilla carga por páginas de 100** al llegar al final.
7. **La lista de productos se vuelve a pedir cuando el stock cambia** (venta, retiro, carrito vaciado o liberado), no en cada autoguardado.
8. **El cobro lee una vez lo que comparten sus líneas:** unidades, cuentas, reservas y precios. El índice de búsqueda se actualiza con una sola escritura.

## Consecuencias

- El precio de una línea puede cambiar un instante después de agregarla, si hay una regla por cantidad.
- Un rechazo de stock se ve como una línea que aparece y se corrige, con un aviso.
- El costo por línea del cobro tiene techo en `billing/tests/test_pos_checkout_queries.py`, y `validate-cart` no hace más consultas con más líneas; ambas pruebas son `ci_gate`.
- Quien pida `fields` y lea un campo que no pidió recibe `undefined`: el POS declara los suyos en `useProducts.ts`.
- Una venta de una línea sigue tardando casi lo mismo: su costo es fijo (asientos, tareas y documentos), no por línea.

## Alternativas consideradas

- **Solo pedir stock y precio en paralelo:** baja a la mitad la espera, pero cada toque sigue dependiendo de la red.
- **Calcular el precio en el navegador:** duplicaría el motor de reglas que el ADR-0163 unificó.
- **Subir el máximo de 200 por página:** cambia el contrato de paginación y agranda la primera carga.

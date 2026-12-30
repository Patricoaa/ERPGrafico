---
id: 0273
title: Los problemas del carrito se explican y se resuelven en la línea
status: Proposed
date: 2026-12-30
author: core-team
---

# 0273 — Avisos del carrito en la línea

Cambia el contrato de [`SummaryPanel`](../../20-contracts/component-summary-panel.md) y amplía el criterio de precio del [ADR-0163](0163-precio-de-venta-como-reglas.md) para «Configurar pedido».

## Contexto

El carrito del POS explicaba los bloqueos en el pie, sin decir qué producto los causaba, y un botón deshabilitado no recibe foco ni se puede consultar con un lector de pantalla. Además:

- En modo táctil, − y + respondían a `pointerdown`: no funcionaban con teclado ni lector de pantalla y cambiaban la cantidad al desplazar la lista.
- Desde 1 unidad, «−» dejaba 0,01. Cada tecla en la cantidad se enviaba al servidor, y varios toques seguidos se contaban como uno.
- Una línea que pedía más de lo disponible se marcaba solo con color y se podía cobrar.

## Decisión

1. **El aviso vive en la línea**, con el botón que lo resuelve. No se repite en el pie, que conserva los motivos que no son de una línea.
2. **El botón bloqueado lleva a la línea.** Se ve atenuado, pero recibe foco y se describe con el aviso.
3. **Pedir más de lo disponible bloquea la venta rápida y «Configurar pedido»**, en existencias y en fabricables de entrega inmediata. Los productos de taller no se bloquean, porque el faltante se fabrica ([ADR-0204](0204-modo-de-cumplimiento-por-linea.md)).
4. **La acción principal es la que se puede usar:** con fabricación, «Configurar pedido».
5. **Descuento y variante van en el menú de la línea**, con texto.
6. **`QuantityStepper` es el único control de cantidad** de los paneles de resumen (POS y calculadora de costos).
7. **El desglose está siempre visible.**
8. **El descuento global es la última línea del carrito**, fija bajo la lista. El menú superior queda con «Retiro de socio» y «Vaciar carrito»; si hay una sola opción, se muestra su icono.
9. **El guardado se muestra en el botón del borrador**, en la barra superior: una línea mientras guarda, un visto al terminar y un aviso que permanece si falló. El icono del borrador no cambia: sigue diciendo el paso o quién lo usa. Bajo `lg` se ve solo el borrador del carrito.

## Consecuencias

- Agregar un descuento por línea cuesta un toque más.
- La línea fija del descuento global le quita alto a la lista; en un teléfono se ven unos dos productos a la vez.
- Mantener pulsado − o + ya no repite: para cantidades grandes se escribe el número.
- El límite del cliente se redondea hacia abajo: una fracción por encima de lo disponible no se marca en la línea y la decide el servidor.

## Alternativas consideradas

- Repetir el aviso en el pie con un enlace a la línea: ocupa espacio de la lista y dice lo mismo dos veces.
- Bloquear solo la venta rápida: el pedido llegaba al cobro con una cantidad que no se puede entregar.

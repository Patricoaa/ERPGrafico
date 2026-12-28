---
id: 0240
title: Las plantillas no se compran ni se usan como material
status: Accepted
date: 2026-12-23
author: core-team
---

# 0240 — Las plantillas no se compran ni se usan como material

Issue #851. Continúa [ADR-0238](0238-nombre-y-datos-de-las-variantes.md) y [ADR-0239](0239-lista-revisada-de-variantes.md).

## Contexto

La venta ya rechaza una plantilla (`inventory/sellable.py`), pero las compras, las LdM y las OT la aceptaban. La plantilla no tiene stock propio: comprarla suma existencias a un producto que nadie vende, y usarla como material descuenta de donde no hay.

En pantalla había cuatro formas de elegir una variante: el modal del POS, una tabla en `ProductSelector`, y listas desplegables distintas en la LdM y en la OT. En las dos últimas la variante era opcional. Editar una orden de compra ocultaba los productos con variantes.

## Decisión

1. **Una plantilla no puede ser línea de compra, componente o sustituto de una LdM, ni material de una OT.** Responde `400` y pide una variante. La regla es `sellable.template_reason`, la misma que usa la venta.
2. **El producto de una LdM sí puede ser una plantilla:** es la LdM que se copia a sus variantes.
3. **`VariantSelectorModal` es el único selector de variantes.** `ProductSelector` lo abre con todo producto que las tenga y nunca devuelve la plantilla, salvo con `shouldResolveVariants={false}`.
4. **Con exactamente dos atributos muestra una tabla**, si caben (hasta cinco columnas); si no, la lista con buscador. *(Reemplazado por [ADR-0263](0263-selector-de-variantes-siempre-en-lista.md): siempre es una lista.)*

## Consecuencias

- Los documentos anteriores no se modifican. Una LdM u orden de compra que ya use una plantilla se puede ver y copiar; para guardar cambios hay que elegir la variante.
- `ProductSelector` pierde `excludeVariantTemplates` y `customDisabled`. Buscar productos ya no pide las variantes de cada plantilla.

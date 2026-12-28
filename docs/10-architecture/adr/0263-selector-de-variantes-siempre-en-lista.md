---
id: 0263
title: El selector de variantes es siempre una lista
status: Accepted
date: 2026-12-28
author: core-team
---

# 0263 — El selector de variantes es siempre una lista

Reemplaza el punto 4 de [ADR-0240](0240-las-plantillas-no-se-usan-en-documentos.md). El resto de ese ADR sigue vigente.

## Contexto

`VariantSelectorModal` mostraba una tabla cuando el producto tenía exactamente dos atributos y hasta cinco columnas, y una lista en los demás casos. El mismo selector cambiaba de aspecto según el producto, y las celdas de la tabla no tenían nombre, buscador ni espacio para la foto. El dueño del producto prefiere la lista.

## Decisión

`VariantSelectorModal` muestra siempre la lista, con cualquier número de atributos. El buscador aparece con más de ocho variantes. Se elimina `variantMatrix`.

## Consecuencias

- El selector se ve igual en POS, ventas, compras, conteos, LdM y OT.
- Un producto con muchas combinaciones exige desplazarse o usar el buscador.
- Las combinaciones que no existen ya no se ven como huecos.

## Alternativas descartadas

- **Un botón para alternar entre lista y tabla:** suma un control a un paso que debe ser rápido.

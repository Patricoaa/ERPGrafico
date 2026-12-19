---
id: 0233
title: Estados, nombres y desbordamiento de las pestañas de trabajo
status: Proposed
date: 2026-12-19
author: fullstack-team
---

# 0233 — Estados, nombres y desbordamiento de las pestañas de trabajo

## Contexto

Las pestañas inactivas tenían borde y la activa no, así que parecían la seleccionada; el hover era igual a la activa. Se llamaban por su código (`CON-22`) y, sin ancho mínimo útil, con ocho abiertas quedaban solo iconos.

## Decisión

- Activa: `bg-card`, línea superior `primary` y texto `font-medium`. Inactivas: sin caja, con separadores entre sí; hover `bg-background`. Un divisor separa la pestaña de la página de las de documento. Se mantiene el chaflán de 15°.
- El texto es `nombre · código` cuando la fila que abrió el documento trae el nombre (`getEntityName`); si no, solo el código.
- Las de documento miden como mínimo `min-w-28` y la fila se desplaza. Si no caben, aparece un menú con el total.
- Bajo `md` la tira se reemplaza por un selector con ese mismo menú.
- El menú permite cerrar la actual o las demás (`closeTabs`, una sola guarda de cambios sin guardar).

## Consecuencias

- Los documentos abiertos desde un enlace o el buscador, sin fila, siguen mostrando solo el código.
- En móvil las pestañas ya no se ven a la vez.

## Alternativas consideradas

- Comprimir sin mínimo (como antes): ilegible.
- `bg-muted` en las inactivas: en oscuro quedan más claras que la activa.

## Referencias

ADR-0101 · ADR-0152 · ADR-0232 · `docs/20-contracts/module-layout-navigation.md` §2.1.1

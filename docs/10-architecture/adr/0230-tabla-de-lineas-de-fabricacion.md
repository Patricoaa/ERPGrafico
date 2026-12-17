---
id: 0230
title: Tabla única para materiales y tercerizados de una fabricación
status: Proposed
date: 2026-12-16
author: fullstack-team
---

# 0230 — Tabla de líneas de fabricación

## Contexto

Los materiales y los servicios tercerizados se cargaban de tres maneras: una tabla con un formulario aparte en la OT, tarjetas para tercerizados y listas en el borrador del POS. El usuario pidió la tabla que se usa al armar una orden de compra.

`WorkOrderMaterial` tiene `defineEntity` y el invariante I13 manda entity-view para las tablas de edición. `EditableCollection` edita números, textos y opciones de filas que ya existen, pero no permite elegir un producto o un proveedor en la fila.

## Decisión

`ProductionLinesTable` (en `features/production`) usa `FormLineItemsTable`, el componente que el árbol de decisión indica para líneas editables, con los selectores compartidos en la fila. La usan los dos pasos de la OT y los dos borradores del POS. Es una excepción a I13 limitada a la carga de líneas; la rectificación sigue en `EditableCollection` y la lectura de materiales en entity-view.

## Consecuencias

- Una sola validación: cantidad con hasta 2 decimales (lo que admite una línea de compra) y precio neto entero (ADR-0151), con el bruto derivado.
- Las cantidades calculadas desde la lista de materiales o al cambiar el volumen se redondean a 2 decimales, con mínimo 0,01.
- Si `EditableCollection` llega a admitir selectores de entidad, esta tabla debe migrar.

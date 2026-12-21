---
id: 0237
title: Productos equivalentes (sustitutos) por línea de LdM
status: Proposed
date: 2026-12-21
author: production-team
---

# 0237 — Productos equivalentes (sustitutos) por línea de LdM

Issue #825 (parte de #187).

## Contexto

Una línea de LdM (`BillOfMaterialsLine`) tiene un único `component` y la restricción `unique_together (bom, component)`. Una fotocopia o impresión puede usar un papel de una marca como primario y otros como respaldo, pero hoy hay que elegir uno: si falta, la LdM no se puede fabricar aunque exista un papel equivalente en bodega.

Tres lugares leen la LdM activa y se verían afectados:

1. **Costo.** `Product.get_bom_cost` suma `cantidad × cost_price` del componente de cada línea.
2. **Cantidad fabricable.** `Product.get_manufacturable_quantity` toma el mínimo de `stock / requerido` entre líneas. El frontend repite la lógica en `features/pos/utils/stock-calculator.ts` y `bom-resolver.ts`.
3. **Materiales de la OT.** `production/services.py` expande la LdM en filas `WorkOrderMaterial` con `source = "BOM"`.

## Decisión

1. **Una línea admite sustitutos.** Se agrega `BillOfMaterialsLineSubstitute` (`line`, `component`, `priority`, `quantity_factor`, `uom` opcional), con `unique_together (line, component)`. El `component` de la línea sigue siendo el **primario** (prioridad 0); los sustitutos van de prioridad 1 en adelante. Un componente no puede aparecer a la vez como primario y sustituto de la misma LdM. Sin sustitutos, el comportamiento es el actual.
2. **Factor de equivalencia.** `quantity_factor` (> 0, por defecto 1) multiplica la cantidad de la línea cuando se usa ese sustituto: un papel que rinde distinto necesita otra cantidad. La cantidad se expresa en la unidad de la línea y se convierte con `UoMService`, como hoy.
3. **Costo de la LdM.** `get_bom_cost` usa el **primario**. Es el costo estándar y no depende del stock del día, de modo que el precio sugerido de un producto no oscila. El análisis de costos muestra además el **rango** (primario … sustituto más caro), solo como información: no alimenta ningún precio ni margen calculado.
4. **COGS real.** Lo consumido manda: `WorkOrderMaterial.component` guarda el material efectivamente usado, y el costo se registra con ese componente. Si difiere del primario, la diferencia queda visible en el análisis de la OT.
5. **Cantidad fabricable.** El stock de una línea es la suma de `stock_i / quantity_factor_i` sobre el primario y sus sustitutos, expresada en la unidad del primario. La cantidad fabricable sigue siendo el mínimo entre líneas y se redondea hacia abajo al final, no por componente. La regla vive en un solo punto del servidor; el frontend la consume desde la API (se retira la copia de `stock-calculator.ts`) o la implementa idéntica y con test de paridad.
6. **Selección en la OT.** Al crear la OT se propone, por línea, el primero de la lista con stock suficiente según prioridad. El operario puede cambiarlo, y el cambio queda en `WorkOrderMaterial`.
7. **Consumo repartido.** Si ningún material alcanza solo, la OT reparte la cantidad entre varios, por orden de prioridad, hasta completarla: una fila de `WorkOrderMaterial` por material usado, con su cantidad equivalente (`quantity_factor` aplicado) y su costo. Solo queda faltante si la suma de todos los equivalentes tampoco alcanza. Es coherente con el punto 5, donde el stock de una línea ya es la suma de sus alternativas.
8. **Reservas.** La reserva de una OT se hace por fila de `WorkOrderMaterial`; al cambiar o repartir un material se libera y se reserva de nuevo. La rectificación trabaja fila por fila y puede reasignar cantidad entre materiales de la misma línea.
9. **Interfaz.** En la pestaña de fabricación del producto, cada línea de LdM muestra sus sustitutos como una lista ordenada que se puede reordenar. Las tablas siguen el contrato de entity-view (I13).

## Alternativas descartadas

- **Un grupo de equivalencia a nivel de producto** (categoría de papeles intercambiables). Sirve para todas las LdM a la vez, pero no permite factores distintos por receta ni un orden de preferencia propio de cada una.
- **Varias LdM, una por material.** Multiplica las recetas, rompe la regla de una sola LdM activa por producto y no suma stock entre alternativas.
- **Costo de la LdM según el sustituto con stock.** El precio sugerido cambiaría con el inventario.

## Consecuencias

- Migración aditiva: no hay datos que transformar, y las LdM existentes quedan sin sustitutos.
- Cambia el contrato de la LdM (serializador y API): requiere este ADR (I12) y actualizar `docs/20-contracts`.
- Las consultas de listado de productos deben precargar los sustitutos y su stock sin crecer con las filas (I14); `get_manufacturable_quantity` no puede hacer consultas por sustituto.
- El consumo repartido (punto 7) hace que una línea de LdM pueda tener varias filas en la OT: las vistas de la OT, la rectificación y el costeo real deben agrupar por línea de origen. Hace falta guardar a qué línea de LdM pertenece cada fila.
- Decisiones tomadas (2026-12-21): consumo repartido entre materiales, y rango de costo solo informativo.

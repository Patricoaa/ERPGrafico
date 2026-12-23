---
id: 0237
title: Productos equivalentes (sustitutos) por línea de LdM
status: Accepted
date: 2026-12-21
author: production-team
---

# 0237 — Productos equivalentes (sustitutos) por línea de LdM

Issue #825 (parte de #187). Revisado por un revisor independiente contra el código el 2026-12-21; sus hallazgos están incorporados abajo.

## Contexto

Una línea de LdM (`BillOfMaterialsLine`) tiene un único `component` y la restricción `unique_together (bom, component)`. Una fotocopia o impresión puede usar un papel de una marca como primario y otros como respaldo, pero hoy hay que elegir uno: si falta, la LdM no se puede fabricar aunque exista un papel equivalente en bodega.

Lo que el código hace hoy y condiciona el diseño:

1. **Quién lee la LdM activa:** `Product.get_bom_cost`, `Product.get_manufacturable_quantity`, `ProductService.check_availability` (`inventory/services.py`), `bulk_clone_bom`, la expansión a `WorkOrderMaterial` (`production/services.py`, con `source = "BOM"`) y `build_stock_context`.
2. **Las líneas se borran y se recrean en cada edición.** `update_bom` hace `lines.all().delete()` y vuelve a crear (`production/services.py:76-79`); lo mismo ocurre en `inventory/services.py` al guardar un producto con LdM anidadas, en `bulk_clone_bom` y en los datos de demostración. Son cinco rutas de escritura.
3. **`WorkOrderMaterial` tiene la restricción única** `(work_order, component, is_outsourced, supplier, uom)`. Hoy no choca porque un componente no se repite dentro de una LdM.
4. **`get_manufacturable_quantity` tiene defectos previos:** ignora `yield_quantity` (que sí usan `get_bom_cost` y la OT), usa stock físico global sin descontar reservas, y ante un fallo de conversión de unidades descarta la línea del mínimo. El frontend (`features/pos/utils/stock-calculator.ts`) repite el cálculo y además suma el consumo del carrito entre ítems, cosa que el servidor no hace.
5. **Las reservas no son registros.** Se calculan como `quantity_planned − quantity_consumed` de las filas de OT abiertas, sin convertir unidades.
6. **El COGS real ya sale del componente efectivo:** `finalize_production` usa `mat.component.cost_price`. Pero `WorkOrderMaterial.save` toma `unit_cost_snapshot` del componente de la fila, que usa el análisis como costo planificado.

## Decisión

### Modelo

1. **Una línea admite sustitutos.** Se agrega `BillOfMaterialsLineSubstitute` (`line`, `component`, `priority`, `quantity_factor`), con `unique_together (line, component)`. El `component` de la línea sigue siendo el **primario**; los sustitutos van de prioridad 1 en adelante. Sin sustitutos, el comportamiento es el actual.
2. **Sin `uom` propio.** La cantidad de un sustituto es `cantidad de la línea × quantity_factor`, expresada en la unidad de la línea y convertida a la unidad base del sustituto con `UoMService`. Un sustituto de categoría de unidad incompatible se rechaza al guardar.
3. **Validaciones.** `quantity_factor > 0`. Un componente aparece **una sola vez en toda la LdM**, sea primario o sustituto, de cualquier línea. Un sustituto no puede ser igual al primario de su línea. Las líneas tercerizadas (`is_outsourced`) no admiten sustitutos.
4. **Escritura centralizada.** Toda escritura de líneas y sustitutos pasa por un único servicio (`BillOfMaterialsService.replace_lines`, en `services.py`, I10) que usan las cinco rutas, incluido el clonado entre variantes. Los sustitutos viajan anidados en `BillOfMaterialsLineSerializer`. Como las líneas se recrean, **nada puede referirse a una línea por FK**.

### Cantidad fabricable

5. **Fórmula.** El stock de una línea es la suma, sobre el primario y sus sustitutos, de `max(0, stock_i en unidad de la línea) / quantity_factor_i`, dividida luego por la cantidad de la línea. Si la conversión de un sustituto falla, se descarta ese sustituto y no la línea. La cantidad fabricable es el mínimo entre líneas, con `floor` al final, y se divide por `yield_quantity`.
6. **Qué stock cuenta.** Stock disponible (físico menos reservado), no físico. El stock de bodega o global se decide en la fase 0 y queda anotado en este ADR antes de aceptarlo.
7. **Una sola regla en el servidor.** La cantidad fabricable de un producto la calcula solo el servidor y ya viaja en la API. El POS necesita además la cantidad sensible al carrito (varios ítems que tiran del mismo grupo); para eso se agrega un endpoint de validación del carrito completo, con asignación por prioridad, y el POS lo consume con una caché optimista. `stock-calculator.ts` se retira cuando ese endpoint exista; hasta entonces se mantiene con un test de paridad contra el servidor.

### Costo

8. **Costo de la LdM:** `get_bom_cost` usa el **primario**. Es el costo estándar y no depende del stock del día, de modo que el precio sugerido no oscila.
9. **COGS real:** lo consumido manda, y ya funciona así (`finalize_production`). Para que el análisis de planificado contra real no pierda la referencia, `WorkOrderMaterial` guarda también `primary_component` y `standard_unit_cost` (el costo estándar del primario), y el análisis compara por grupo y no por componente.
10. **Rango de costo informativo:** el análisis de la LdM muestra el rango primario … sustituto más caro. No alimenta ningún precio ni margen calculado.

### Orden de trabajo

11. **Selección en la OT.** Al crear la OT se propone, por línea, el primero con stock disponible suficiente según prioridad, mirando la bodega de la OT. El operario puede cambiarlo. `WorkOrderMaterial` guarda una **clave de grupo estable** por OT (`bom_line_group`, entero) y `primary_component`, no una FK a la línea. Las OT existentes no tienen clave: cada fila es su propio grupo.
12. **Consumo repartido (decidido el 2026-12-21).** Si ningún material alcanza solo, la OT reparte la cantidad entre varios por prioridad: una fila por material usado, con su cantidad equivalente. Solo hay faltante si la suma tampoco alcanza. Se construye en la última fase. Requisitos: la suma de las filas cuadra con el total (el resto va a la última fila); `update_volume` vuelve a repartir dentro del grupo en vez de escalar cada fila; la rectificación puede reasignar entre materiales del mismo grupo, lo que exige poder crear en esa etapa una fila de planificado 0 (hoy `_computed_quantity` y `_assert_positive_quantity` lo impiden).
13. **Reservas.** Como se calculan a partir de las filas, cambiar o repartir un material las ajusta sin más. Como parte de la fase 0 se corrige que `quantity_planned` se sume sin convertir unidades.

### Interfaz

14. Los sustitutos se editan dentro de la línea, en la pestaña de fabricación del producto, como lista ordenada que se puede reordenar. El formulario anidado se diseña aparte (I9, I13).

## Fases

| Fase | Contenido | Efecto visible |
|---|---|---|
| 0 | Sanear sin sustitutos: `yield_quantity` en la cantidad fabricable (servidor y POS), decidir qué stock cuenta, convertir unidades en las reservas, recortar negativos, servicio único de escritura de líneas | Cantidades correctas hoy |
| 1 | Modelo, validaciones, serializador anidado, clonado, edición | Ninguno en cálculos |
| 2 | Cantidad fabricable con sustitutos en el servidor, precarga (I14), endpoint de carrito para el POS | El POS deja de bloquear ventas si hay papel equivalente |
| 3 | OT con selección de material, clave de grupo, costo estándar del primario, análisis por grupo | La OT usa el material con stock |
| 4 | Consumo repartido | Sin faltantes falsos |
| 5 | Rango de costo informativo | Análisis |

La fase 5 es la de menor riesgo y puede adelantarse.

## Alternativas descartadas

- **Un grupo de equivalencia a nivel de producto.** Sirve para todas las LdM a la vez, pero no permite factores distintos por receta ni un orden de preferencia propio.
- **Varias LdM, una por material.** Rompe la regla de una sola LdM activa por producto y no suma stock entre alternativas.
- **Costo de la LdM según el sustituto con stock.** El precio sugerido cambiaría con el inventario.
- **FK desde la OT a la línea de LdM.** Las líneas se recrean en cada edición.

## Consecuencias

- Migración aditiva de datos, pero **no de código**: obliga a reescribir las cinco rutas de escritura de líneas y a corregir errores existentes de la cantidad fabricable (fase 0).
- Cambia el contrato de la LdM (serializador y API): requiere este ADR (I12). No hay hoy un contrato de LdM propio en `docs/20-contracts`; `api-contracts.md` la trata de forma genérica y se actualiza ahí.
- I14: los sustitutos y su stock se precargan en `product_stock_queryset`, `list_products`, `check_availability` y `build_stock_context`; cada ruta lleva un test de número de consultas. `get_manufacturable_quantity` no puede hacer consultas por sustituto.
- Una línea de LdM puede terminar con varias filas en la OT (fase 4): las vistas de la OT, la rectificación y el costeo real agrupan por la clave de grupo.
- Sin verificar en la revisión: permisos de los sustitutos (se heredan de LdM y producto) y el editor anidado de LdM del frontend.

## Estado de la implementación (2026-12-23)

Aceptado con las seis fases mergeadas (#829–#834; PRs #841, #842, #845–#849). Diferencias respecto del diseño y lo que queda:

- La OT guarda el factor de equivalencia (`WorkOrderMaterial.equivalence_factor`) además de la clave de grupo, para agrupar cantidades en términos del primario sin recalcular costos. El análisis de producción agrupa por cantidad, no por costo.
- El rango de costo de la fase 5 sale en `bom.cost_range` del análisis de costos; el costo estándar sigue siendo el del primario.
- Fase 4: la rectificación agrega al grupo una fila con planificado 0 mediante `POST /production/orders/{id}/add-group-material/`. **Falta su interfaz.**
- Ninguna fase se ha probado en navegador (POS, selector de la OT, reparto, análisis agrupado, rango de costo).
- #839 (retirar el ignore de pip-audit de pillow) queda fuera del ADR y abierta.

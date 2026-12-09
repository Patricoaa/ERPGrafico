---
id: 0204
title: Modo de cumplimiento de fabricación por línea de venta
status: Accepted
date: 2026-12-09
author: production-team
---

# 0204 — Modo de cumplimiento de fabricación por línea de venta

Issue #402. Modifica [ADR-0102](0102-work-order-stage-graph-owned-by-server.md) §5 (flujo Express).

## Contexto

El modo de fabricación era un atributo del producto: **Express** (`mfg_auto_finalize`: la OT se crea y se cierra al despachar) o **Avanzado** (`requires_advanced_manufacturing`: la OT se crea al confirmar y el despacho espera a que termine). La fase 0 del #402 (PR #612) dejó exactamente esos dos modos y eliminó el tercero, «Simple», al que no se podía llegar desde la ficha.

Quedaban dos problemas:

1. **Un mismo producto no puede ser rápido unas veces y de taller otras.** «Impresiones» se entrega al momento si es una fotocopia, pero va al taller si necesita diseño. Hoy obliga a tener dos productos con la misma LdM.
2. **El modo se leía del producto en cada operación.** Si un producto cambiaba de Express a Avanzado con ventas ya confirmadas, esas líneas quedaban sin OT y no podían despacharse nunca. En el cambio contrario, una línea podía despacharse sin que su OT hubiera terminado.

Se descartó deducir la entrega inmediata solo de la LdM y del stock de componentes: tener los insumos no significa poder entregar ya. Una pieza con preimpresión, impresión y postimpresión saldría «inmediata».

## Decisión

1. **El modo pertenece a la línea, no al producto.** `SaleLine.fulfillment_mode` vale `QUICK` (entrega inmediata) o `WORKSHOP` (taller), y es nulo en líneas no fabricables. Se calcula y se **congela al confirmar la venta**; cambiar el producto después no afecta a las ventas en curso.
2. **Regla de resolución** (`sales/fulfillment.py`, `resolve_fulfillment_mode`): una línea fabricable es `QUICK` si se cumplen las tres condiciones siguientes; si no, es `WORKSHOP`.
   - el producto **permite** entrega inmediata;
   - la línea no pide ninguna fase (`manufacturing_data.phases`: preimpresión, impresión, postimpresión);
   - la línea no trae planificación de taller (`materials_draft`, `outsourced_draft`).
   «Permitir» es un permiso del producto, no una obligación: con fases activas, la línea va al taller.
3. **Confirmación, despacho y producción leen la línea** (`fulfillment_mode_of`: el modo congelado, o el resuelto si la línea aún no tiene uno, como en borradores, líneas agregadas después o datos anteriores a este ADR):
   - al confirmar se crea la OT de cada línea `WORKSHOP`; las líneas `QUICK` la reciben al despacharse, ya finalizada (ADR-0102 §5);
   - el despacho de una línea `WORKSHOP` exige su OT terminada;
   - `create_from_sale_line` finaliza la OT solo si la línea es `QUICK`, y en ese caso no crea la tarea de asignación de materiales.
4. **Una OT rápida no pasa por rectificación** (igual que Express hoy). **Con entrega programada, la OT rápida se finaliza al despachar.**
5. **Compatibilidad del contrato.** La línea expone `fulfillment_mode`. Sus campos `requires_advanced_manufacturing` y `mfg_auto_finalize` pasan a derivarse del modo de la línea (`WORKSHOP` y `QUICK`), así que los clientes actuales siguen funcionando y ven el modo real de cada línea.

### Fases siguientes (#402)

- **Fase 2 — ficha y POS.** Ver la enmienda de abajo.
- **Fase 3 — stock terminado.** Un fabricable con inventario sale de bodega sin OT mientras haya stock terminado, y solo se fabrica el faltante. Una línea con especificaciones propias (diseño, fases o archivos) siempre va a OT de taller.
- **Fase 4 — retiro.** Se eliminan las banderas antiguas del producto y `ProductManufacturingProfile`, y se actualizan los contratos y la analítica.

## Consecuencias

- Las líneas de ventas confirmadas reciben su modo en la migración `sales.0027` (misma regla, aplicada a pedidos que no están en borrador). La migración `inventory.0045` normaliza antes los productos.
- Con los productos actuales el comportamiento no cambia: las líneas de productos Express no traen fases (el POS no abre el drawer para ellas) y las de productos Avanzados no lo permiten.
- Corrige la línea varada (§Contexto 2): el despacho ya no depende del estado actual del producto.
- La resolución no consulta el stock de componentes: si faltan, el despacho de una línea `QUICK` falla, como en Express hoy, y la tarjeta del POS sigue bloqueando el producto sin componentes.
- Las notas de débito siguen decidiendo por producto: sus ítems no traen datos de fabricación, así que el resultado coincide con el de la línea.

## Enmienda (2026-12-09) — fase 2: ficha, POS y etapas por defecto

1. **Ficha.** El selector Express/Avanzado se reemplaza por el interruptor **«Permite entrega inmediata»** (`mfg_auto_finalize`), y las etapas del producto (`mfg_enable_*`) quedan siempre visibles como **etapas por defecto**. El campo conserva su nombre hasta la fase 4, que retira las banderas antiguas; renombrarlo ahora obligaría a mantener dos nombres en la API.
2. **Etapas por defecto en la regla.** Una línea sin etapas propias (`manufacturing_data.phases` ausente) toma las del producto. El drawer siempre escribe las tres etapas, así que las de la línea mandan sobre las del producto. La migración `inventory.0046` apaga las etapas de los productos Express: estaban ocultas e ignoradas, y con esta regla mandarían sus ventas al taller.
3. **Checkout.** El paso «Fabricación» aparece con cualquier línea fabricable. Solo es obligatorio configurar las líneas de taller; en una línea que permite entrega inmediata, el vendedor puede agregar etapas (la línea pasa a taller) o volver a entrega inmediata (etapas explícitamente apagadas). El cliente por defecto se rechaza solo si alguna línea va al taller, y se vuelve a revisar en el paso «Fabricación».
4. **Venta rápida del POS.** Se bloquea solo si alguna línea va al taller (`hasWorkshopItems`). Una venta solo de líneas de entrega inmediata, como una fotocopia, sigue siendo de un clic.
5. **Una sola regla en ambos lados.** El cliente resuelve el modo con `lineFulfillmentMode` (`@/lib/manufacturing-mode`), la misma regla que `sales/fulfillment.py`; el modo congelado del servidor manda cuando existe.


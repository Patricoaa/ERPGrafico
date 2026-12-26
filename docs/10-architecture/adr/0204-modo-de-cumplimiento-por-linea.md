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
- **Fase 3 — stock terminado.** Ver la enmienda de la fase 3, abajo.
- **Fase 4 — retiro.** Ver la enmienda de la fase 4, abajo.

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

## Enmienda (2026-12-09) — fase 3: despacho desde stock

1. **Tercer modo, `STOCK`.** Una línea de un producto sin entrega inmediata, con inventario (`track_inventory`) y sin especificaciones propias, sale de bodega. Son especificaciones propias: etapas activas, diseño, archivos, especificaciones o descripciones escritas, folio, tipo de impresión o planificación de taller (`has_own_specs` en `sales/fulfillment.py`; `hasOwnSpecs` en el cliente). Con alguna de ellas, la línea es un trabajo a medida y va al taller, como decidió el usuario.
2. **Solo se fabrica el faltante.** Al confirmar, antes de que la reserva de la propia orden cuente, se mide el stock disponible de cada producto y se reparte entre sus líneas `STOCK` en orden. Por cada faltante se crea una **OT de reposición** (`WorkOrderService.create_stock_replenishment`): una OT manual del producto por la cantidad faltante, con sus etapas por defecto, ligada a la orden de venta (no a la línea). Al finalizar, deja el producto en bodega; si la venta se anula, la OT se anula con ella. Si su creación falla, la venta queda confirmada y se crea una tarea `OT_CREATION_FAILED`, igual que con las OT de taller.
3. **El despacho de una línea `STOCK` lo controla el stock, no una OT,** como en un almacenable. La restricción de stock estricta (`restrict_stock_sales`) ya no bloquea fabricables: su faltante se fabrica.
4. **POS.** Un fabricable de taller ya no se bloquea por falta de stock terminado. Al tope de cantidad por componentes se suma el stock terminado. La venta rápida se bloquea si una línea `STOCK` pide más de lo disponible. En el paso «Fabricación», una línea `STOCK` no exige configuración; si se le agregan especificaciones, pasa al taller y puede volver a stock.
5. **Límite conocido.** Las líneas de taller de un producto con inventario también reservan stock, aunque su OT fabrique lo suyo. Eso puede crear una OT de reposición de más: es conservador, no deja ventas sin cubrir. Las notas de débito (`billing/note_checkout_service.py`) siguen leyendo las banderas del producto; se revisan en la fase 4.

## Enmienda (2026-12-09) — fase 4: retiro de las banderas antiguas

1. **Renombre.** `Product.mfg_auto_finalize` pasa a `allows_immediate_delivery` («Permite entrega inmediata»), en el modelo, la API y el frontend. La migración `inventory.0047` usa `RenameField`, también en el historial, así que no se pierde ningún valor. La propiedad `Product.is_express` pasa a `Product.allows_immediate`.
2. **Retiro.** Se eliminan `Product.requires_advanced_manufacturing` (era su complemento) y el modelo `ProductManufacturingProfile` (T-44, sin leer desde la fase 0), en `inventory.0048`. Se revierte la decisión D-02 de ADR-0016.
3. **Contrato de la línea.** La línea de venta deja de exponer las banderas derivadas `requires_advanced_manufacturing` y `mfg_auto_finalize`. Expone `fulfillment_mode` y, para resolver de nuevo un borrador en el cliente, el permiso `allows_immediate_delivery` y las etapas por defecto del producto. La línea de compra deja de exponer `requires_advanced_manufacturing`. Las pantallas que preguntaban «¿esta línea espera su OT?» leen ahora `fulfillment_mode === "WORKSHOP"`: hub, asistente de OT, acciones de la orden y disponibilidad de despacho. En el checkout, editar la fabricación de una línea borra su modo resuelto, para que se resuelva de nuevo con los datos nuevos.
4. **Hub de la orden.** «Producción» queda en advertencia solo si una línea de taller no tiene OT. Las líneas `QUICK` y `STOCK` no tienen OT propia.
5. **Analítica.** Las capacidades del producto (ADR-0144) cambian `express` por `immediate_delivery` y el segmento `MANUFACTURABLE_EXPRESS` por `MANUFACTURABLE_IMMEDIATE`. El rendimiento de fabricación ya no omite etapas y lead time de un producto que permite entrega inmediata: solo excluye las OT de líneas `QUICK`, que se cierran al momento. Las OT de taller del mismo producto sí cuentan.
6. **Notas de débito.** Deciden con el permiso del producto: crean la OT al emitir la nota si el producto no permite entrega inmediata, y si no la crean al despachar. Se quitaron los `print` de depuración.


## Enmienda (2026-12-20) — notas de débito y borrador del POS

Reemplaza el punto 6 de la enmienda de fase 4.

1. **La línea de una nota de débito es una línea de venta más.** Guarda los datos de fabricación del asistente y congela su `fulfillment_mode` al emitir la nota. `WORKSHOP` crea su OT; `STOCK` crea una OT de reposición solo por el faltante; `QUICK` la crea al despachar.
2. **El despacho de la nota respeta el modo.** Lo que aún debe fabricarse no sale con la nota; `create_delivery_from_note` exige la OT finalizada en las líneas de taller.
3. **Se quita la prohibición** de emitir notas de débito por fabricables sin inventario en `SalesService.create_note`.
4. **El borrador del carrito no reserva contra su propia venta.** El checkout POS lo borra antes de confirmar, en la misma transacción.
5. **Archivos de diseño.** El asistente de notas los envía como el POS, `line_<n>_design_<m>`, donde `n` es la posición de la línea en `selected_items`; la OT de la línea los adjunta al crearse (#810).

## Enmienda (2026-12-26) — variantes sin disponibilidad en el selector del POS

El selector de variantes del POS no deja elegir una variante que no se puede surtir y dice por qué: «Sin stock» (almacenable sin existencias), «Sin LdM» (fabricable sin LdM vigente) o «Sin insumos» (con LdM, pero sus componentes no alcanzan o los consume el resto del carrito). Un producto de taller con stock terminado se puede elegir igual.

Modifica el punto 4 de la fase 3 solo para las variantes: ofrecer una de taller sin insumos no servía, porque el carrito la rechazaba al agregarla. Los productos sin variantes siguen igual en la grilla. La regla vive en `variantBlockReason` (`features/pos/utils/product-availability.ts`).

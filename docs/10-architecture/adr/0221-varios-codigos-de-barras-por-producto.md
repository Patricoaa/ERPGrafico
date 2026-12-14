---
id: 0221
title: Un producto tiene varios códigos de barras, distintos de su SKU
status: Proposed
date: 2026-12-14
author: fullstack-team
---

# 0221 — Varios códigos de barras por producto

**Relacionado:** ADR-0166 (códigos de documentos internos).

## Contexto

`Product.code` servía a la vez de SKU y de código de barras: registrar el EAN de un proveedor obligaba a pisar el SKU, y un producto con varios códigos no se podía representar (#721).

## Decisión

1. Modelo `ProductBarcode` (producto, código, descripción). El código es único sin distinguir mayúsculas y no puede coincidir con el SKU o el código interno de otro producto, ni con la forma de un documento interno (`ERP<tipo><pk>`). Las reglas viven en `inventory/barcodes.py`.
2. `code` queda como SKU. No se migran datos: el escaneo sigue reconociendo `code` e `internal_code`.
3. La API de productos lee y escribe `barcodes` como lista completa; omitirla no la toca. `GET /inventory/products/by-code/` resuelve un código exacto, variantes incluidas.
4. La interfaz los gestiona en la pestaña Logística («Unidades y códigos» en servicios). En productos con variantes se registran en cada variante.
5. El POS busca primero en la lista cargada y, si no está, consulta `by-code/`.
6. En el conteo de inventario cada escaneo suma 1 al stock real; la línea sin contar parte de 0 y un producto que falta se agrega. Las líneas traen `product_barcodes`.

## Consecuencias

- Un escaneo identifica a un solo producto.
- El código de un producto archivado sigue reservado; hay que quitarlo de ese producto para reutilizarlo.
- En el conteo, el escaneo también actúa con el cursor en una cantidad: `useKeyboardScan` admite `captureIn` y `onBurstStart` para deshacer lo que el lector escribió antes de reconocerse.
- Con el cursor en un buscador o selector, el lector escribe ahí, como en el resto del sistema. Los códigos de menos de 6 caracteres no se reconocen como escaneo.
- El escaneo en entrega y recepción queda para una entrega posterior de #721.

## Alternativas consideradas

- Unidad de medida por código (empaques): descartada por ahora.
- Lista de códigos en un campo del producto: no permite garantizar la unicidad en la base.

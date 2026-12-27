---
id: 0253
title: Las líneas de orden separan lo emitido de lo reservado
status: Accepted
date: 2026-12-26
author: core-team
---

# 0253 — Las líneas de orden separan lo emitido de lo reservado

## Contexto

Una misma orden decía «Folio pendiente» en la cabecera y «Facturado 2.010/2.010» en sus líneas (P1-6 de la auditoría UI/UX, épica #873). La cabecera ignora los borradores; `quantity_invoiced` (ADR-0081) los cuenta, porque su función es impedir que la misma cantidad se facture dos veces.

## Decisión

1. `quantity_invoiced` no cambia: es lo **reservado** por facturas no anuladas, borradores incluidos, y sigue siendo el tope para volver a facturar.
2. Las líneas de OV y OC exponen además `quantity_issued`: la suma de sus facturas principales **emitidas**, es decir, ni en borrador ni anuladas y con folio. Es la misma regla que usa la cabecera (`billingStage`). Las notas de crédito y débito no cuentan.
3. Es un valor calculado, no una columna: los selectores de lectura lo anotan con `InvoicingService.issued_quantity()`, dentro de la consulta de las líneas. `null` significa que esa respuesta no lo cargó, no que sea cero.
4. En la interfaz, «Facturado» muestra lo emitido y, si hay, «N en borrador».

## Consecuencias

- La API agrega un campo; ninguno cambia de significado.
- Sin migración, sin recálculo de datos y sin consultas nuevas por fila (I14).
- Una respuesta de escritura puede traer `quantity_issued: null`; la interfaz usa entonces `quantity_invoiced` hasta recargar.

## Alternativas descartadas

- **Excluir los borradores de `quantity_invoiced`:** permitiría facturar dos veces la misma cantidad.
- **Guardar otra columna:** habría que recalcularla en cada cambio de estado o de folio, y quedaría desfasada si una ruta lo olvida.

---
id: 0216
title: Cierres como pantalla de trabajo por ejercicio y mes, con resumen de cierre en el backend
status: Proposed
date: 2026-12-13
author: platform-team
---

# 0216 — Cierres como pantalla de trabajo por ejercicio y mes

## Contexto

`/accounting/closures` era una colección en árbol (ejercicio → 12 meses, `closureEntity`) con las
acciones en el menú de cada fila y el checklist contable en un modal. Cerrar un mes obligaba a buscar la
fila, abrir menús y alternar entre modales, y la pantalla no mostraba qué faltaba en cada mes.

## Decisión

1. La pantalla deja de ser una colección de entidad. Es un selector de ejercicio, un `radiogroup` de 12
   cards de mes (`CardSurface`, rol `choice`) y dos paneles del mes elegido: cierre tributario y cierre
   contable. No lleva la barra de colección (ADR-0158) ni `defineEntity` (I13): la tira elige un
   contexto, no lista registros.
2. El checklist del período contable deja el modal y vive en el panel contable.
3. Los asistentes (F29, cierre anual, nuevo ejercicio) no cambian.
4. Endpoint de lectura nuevo: `GET /api/tax/accounting-periods/overview/?year=YYYY`. Devuelve siempre
   12 meses `{ month, tax, acct, draft_entries_count, draft_invoices_count }`, con consultas constantes.
   Exige `tax.view_accountingperiod`.

5. La reapertura deshace el cierre en orden inverso: primero el período contable, después el F29.
   Antes cada servicio exigía el otro abierto, así que un mes con ambos cerrados no se podía reabrir.
   `AccountingPeriodService.reopen_period` deja de mirar el período tributario;
   `TaxPeriodService.reopen_period` sigue exigiendo la contabilidad abierta.
6. La reapertura del ejercicio reabre sus períodos a través de ese servicio, para desbloquear los
   asientos y registrar `PeriodReopenLog`.

## Consecuencias

- Las cards muestran "Tareas pendientes" sin pedir `status_check` mes por mes.
- Se eliminan `closureEntity`, `closureActions`, `closureTree` y `AccountingPeriodCloseChecklistModal`.
- Se pierde la vista de varios ejercicios a la vez.
- Con la contabilidad reabierta y el F29 cerrado se pueden modificar asientos de un mes ya declarado.
  Las facturas siguen bloqueadas.

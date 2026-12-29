---
id: 0219
title: La mesa de conciliación es un modal 2xl, no una pestaña del espacio de trabajo
status: Proposed
date: 2026-12-13
author: treasury-team
---

# 0219 — Mesa de conciliación en modal

## Context

ADR-0112 (punto 5) puso la mesa de conciliación en una pestaña del espacio de trabajo. La pantalla apilaba título, franja de saldos y avance, barra de colección, leyenda de colores y encabezado por columna, más un pie y una barra flotante, con los pendientes contados tres veces. Conciliar es una tarea de enfoque: el caso habitual es una línea contra un movimiento, repetido hasta cerrar la cartola.

## Decision

1. **La mesa es un `BaseModal` `2xl`** (`ReconciliationWorkbenchModal`). `openWorkbench(statementId)` la abre sobre el espacio de trabajo; el tipo de pestaña `workbench` se retira. Reemplaza el punto 5 de ADR-0112. Desde el 2026-12-29 usa `3xl` ([ADR-0231](0231-modal-3xl.md)): son dos tablas lado a lado y con `2xl` quedaban estrechas.
2. **Una franja por función.** La cabecera lleva la cartola (avance, Auto-match y ⋮ con Inteligencia, Descargar original y Eliminar; los saldos bajo demanda). Un solo pie muestra lo que falta y la confirmación o, con selección, Banco, Tesorería, Diferencia y Conciliar.
3. **Solo kinds del core.** Las listas usan `date`, `stack` y `flow`; «Conciliados» es una tabla en árbol (`date`, `stack`, `flow`, `money`, `status`). Los kinds propios de la mesa se eliminan.
4. **Conciliar sin diferencia no pide confirmación** y ofrece «Deshacer» durante 8 segundos (usa `unmatch`). Con diferencia se mantiene el diálogo de ajuste y no hay «Deshacer».
5. **Soltar un movimiento sobre una línea selecciona ambos**, sin conciliar: el pie muestra la diferencia antes de confirmar.
6. **`Collection.Toolbar` admite `leading`** (solo con `query`): el control que abre la barra, antes del buscador. La barra queda en una fila, sin la fila de utilidades vacía ni el total mientras no hay filtros.
7. La ficha que se abre desde la mesa usa `DrawerScope` con `boundary: "screen"` para quedar sobre el modal.

8. **Superficie `bg-card`**, como los demás modales de trabajo (ADR-0218). Las cabeceras de sus tablas no son fijas y «Pendientes / Conciliados» es un `ToggleGroup` segmentado.
9. **Auto-match concilia solo pares sin diferencia de monto** y los confirma si quien lo lanza tiene `treasury.confirm_bankstatement`; si no, quedan «Por confirmar» en Conciliados.
10. **Un movimiento o lote agrupado deja de estar disponible:** no se sugiere, no entra en Auto-match, no admite un segundo grupo y la lista de pendientes lo excluye con el parámetro `unmatched=true` de `/treasury/payments/`.

## Consequences

- Positive: más filas visibles, una sola superficie de enfoque y menos clics en el cruce 1 a 1.
- Negative: no se puede cambiar de pestaña a mitad de una conciliación. Lo conciliado queda guardado; al cerrar solo se pierde la selección.
- Negative: un cruce erróneo sin diferencia ya no tiene un paso previo de confirmación; queda «Deshacer» y «Revertir» en Conciliados mientras la cartola sea borrador.

## Alternatives considered

- **Cola de líneas y candidatos de la línea elegida.** Más limpia, pero los cruces de varias líneas son menos naturales.
- **Mantener la pestaña y solo depurar el layout.** El usuario fijó el modal como requisito.

## References

- [ADR-0112](0112-bank-statement-lifecycle-and-workbench-tab.md) · [ADR-0101](0101-workspace-tab-bar.md) · [ADR-0158](0158-barra-de-coleccion-unificada.md) · [ADR-0159](0159-collection-seleccion-controlada-tono-y-arrastre.md)

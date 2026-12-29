---
id: 0264
title: La ficha del cuadre son paneles con tablas de candidatas y muestra cómo quedaría al guardar
status: Accepted
date: 2026-12-29
author: core-team
---

# 0264 — Ficha del cuadre en paneles

Enmienda [ADR-0141](0141-cuadre-unificado-por-grupo.md) (D7, D13 y su párrafo «Invariante 13»). Las reglas del cuadre y el guardado con `apply/` no cambian.

## Contexto

La ficha del cuadre apilaba una sección «Grupo», tres columnas numeradas y tarjetas de candidatas de unos 130 px de alto: se veían tres o cuatro a la vez, y «Guardar» quedaba lejos de los montos que lo justifican. La mesa de conciliación bancaria (ADR-0219) resuelve la misma tarea con paneles de alto completo, tablas compactas y los totales en el pie. El dueño del producto pidió esa estructura y aprobó una maqueta.

## Decisión

1. **Se comparte la estructura visual, no la lógica.** `WorkbenchPane` y `WorkbenchStat` (`@/components/shared`) son el panel y el total del pie de las dos mesas. Cada una conserva sus datos, su selección y su guardado.
2. **Paneles de alto completo** con desplazamiento propio: ERP, TUU y SII en ventas; ERP y SII en compras. El panel ERP cede ancho cuando ya tiene documento. En pantallas angostas se apilan. La ficha sigue siendo un `EntityDrawer` `catalog`, con tamaño `master`; el contrato admite `WorkbenchPane` como cuerpo de ese arquetipo.
3. **«En este cuadre» son tarjetas** (`FiscalMatchLinkedCard`): llevan enlace, pago, error y «Quitar» / «Deshacer».
4. **«Sin cuadrar» es una tabla de entity-view** (`fiscalMatchCandidate.entity.ts`), con el kind `fiscalMatchCandidate` para mostrar las advertencias bajo el registro. Reemplaza la excepción a la invariante 13 de ADR-0141. `FiscalMatchCandidateCard` queda solo en `FiscalMatchPickerPanel`.
5. **`Collection` admite una selección para elegir** (`selection.picker`): sin «seleccionar todo», la fila completa elige, cada control lleva el nombre de su registro, una fila se puede bloquear y `single` da semántica de radio.
6. **La cabecera reemplaza a la sección «Grupo».** Dirección, fecha y última revisión van en el subtítulo; el estado, a la derecha; «Devolver al cruce automático», en el menú ⋮ (component-entity-drawer.md §5).
7. **Con cambios en espera, el estado dice cómo quedaría «al guardar».** `outcomeOf` repite las reglas de `states.py` solo donde la ficha tiene los datos; si no los tiene, dice «Se evalúa al guardar». El estado válido es siempre el que devuelve el servidor.
8. **TUU se compara con `tuu_expected_amount`**, un campo nuevo de la ficha: la suma de los cobros que deben pasar por el terminal. En un pago mixto no es el total del documento.

## Consecuencias

- Se ven más candidatas a la vez, y los montos quedan junto a «Guardar».
- Las reglas de estado viven en dos lugares. Si cambia `states.py`, hay que revisar `fiscalMatchOutcome.ts`; un desfase muestra una predicción errada, no guarda datos errados.
- La ficha hace dos consultas más al cargar. La lista no cambia.

## Alternativas descartadas

- **Una mesa genérica para banco y cuadre:** la bancaria une dos listas por diferencia de monto; el cuadre une hasta tres partes con reglas por tipo de documento. Compartir la lógica pediría opciones para cada diferencia.
- **Mantener las tarjetas de candidatas:** ocupan el triple de alto para los mismos datos.
- **Que el servidor calcule el estado previsto:** exacto, pero agrega una petición por cada selección.

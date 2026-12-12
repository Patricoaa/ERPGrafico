---
id: 0208
title: Kind `dueDate` — el vencimiento se lee en palabras
status: Proposed
date: 2026-12-11
author: frontend-team
---

# 0208 — Kind `dueDate` del núcleo de entity-view

**Relacionado:** ADR-0087 (entity-view; este ADR añade un kind al núcleo, Puerta B), ADR-0206 (`stack`), ADR-0207 (estado por excepción), `audit/tablas-kinds-v2-sistema.html` (§ `dueDate`).

## Contexto

Las columnas de vencimiento muestran solo la fecha («03/12/2026»). Quien mira la tabla tiene que restar mentalmente contra hoy para saber si algo venció, vence esta semana o está lejos. El kind `date` no puede decirlo: no sabe si el ítem sigue abierto (una cuota pagada con fecha pasada no está «vencida»).

**Puerta B (≥3 entidades de ≥2 features).** Medido por búsqueda de campos `f.date` de vencimiento: `check`, `creditCardStatement`, `loanInstallment`, `bankLoan` (tesorería), `cashFlowMaturity` (finanzas) y, sin migrar en este PR, `subscription` (compras) y `subscriptionAnalysis` (inventario). Cumple con holgura.

**Qué no entra.** El kind `delta` de la maqueta v2 **no** se añade: ya existe `statementVariance` (finanzas) con polaridad `higher-is-better` / `lower-is-better`, y es su único consumidor; no cumple la Puerta B ni vale duplicarlo. El kind `ref` tampoco: sin tres casos concretos, y choca con «el folio va en su propia columna».

## Decisión

Se añade al núcleo el kind **`dueDate`**, con el constructor `f.value("dueDate", …)`.

```ts
dueDate: { value: { date: ISODate | null | undefined; open: boolean }; options: Record<never, never> }
```

- La entidad declara si el ítem sigue **abierto** (`open`), porque el estado que lo cierra es de cada dominio (cheque cobrado, cuota pagada, estado de tarjeta saldado). El kind no infiere nada.
- Abierto: bajo la fecha, una línea `2xs` con la distancia en días calendario: `vencido hace N d` (tono destructivo, semibold), `vence hoy` / `vence en N d` (≤ 7 días, advertencia) y `en N d` (más lejos, tenue). El estado lo dice el texto; el color solo lo refuerza (AX-7).
- Cerrado o sin fecha: la fecha sola, o el marcador vacío.
- Texto, orden y exportación usan la fecha simple; la lectura en palabras es solo de pantalla.
- Usa `DataCell.Date` y `DataCell.Secondary`; sin colores crudos, sin `StatusBadge` (I7 intacto: es texto, no un renderizador de estado).

## Consecuencias

- La fila pasa a dos líneas mientras el ítem está abierto (como `stack`); por eso no es el valor por defecto de `date`.
- Depende del reloj del navegador, fijado con `Date` simulado en las pruebas (`formatters.dueHint` acepta `now`).
- Entidades migradas: `check`, `creditCardStatement`, `loanInstallment`, `bankLoan` (`nextDueDate`) y `cashFlowMaturity`. Quedan las suscripciones (compras, inventario): dependen de cómo se marca una suscripción inactiva.
- El test del contrato (`entity-view.contract.test.ts`) fija ahora 15 kinds núcleo.

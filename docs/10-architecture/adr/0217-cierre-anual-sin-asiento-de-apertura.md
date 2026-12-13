---
id: 0217
title: El cierre anual no genera asiento de apertura
status: Proposed
date: 2026-12-13
author: platform-team
---

# 0217 — El cierre anual no genera asiento de apertura

## Contexto

Saldos de cuentas y reportes son acumulativos: suman todo el libro hasta la fecha pedida. El cierre
anual generaba además un asiento `APERTURA-` en el año siguiente con todos los saldos de balance, así
que desde ese año quedaban duplicados, sin descuadrar (#729). La reapertura, además, fechaba los
reversos el día en que se hacía y dejaba el año con resultados en cero (#728).

## Decisión

1. El cierre anual genera solo el asiento de cierre. El resultado queda en «Utilidad del Ejercicio»
   hasta que la distribución de utilidades lo reparta, que ya lo tomaba de ahí.
2. Se eliminan `generate_opening_entry` y `POST /accounting/fiscal-years/{year}/generate-opening/`.
3. La reapertura fecha cada reverso en la fecha del asiento que revierte. Las anulaciones siguen
   fechándose hoy.
4. `FiscalYear.opening_entry` se conserva para los ejercicios cerrados antes: su reapertura lo reversa.

## Consecuencias

- Sin distribución de utilidades, los resultados se acumulan en «Utilidad del Ejercicio»; no pasan
  solos a «Resultados Acumulados».
- Los ejercicios ya cerrados siguen inflados hasta reabrirlos y cerrarlos de nuevo (no es posible si
  su distribución está ejecutada: primero hay que anularla).
- La medición de consultas de `generate_opening_entry` que cita ADR-0115 ya no existe.

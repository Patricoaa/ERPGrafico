---
id: 0199
title: Las API keys de SimpleAPI y TUU muestran las mismas columnas
status: Accepted
date: 2026-12-08
author: core-team
---

# 0199 — Columnas comunes de API keys

## Contexto

Las dos integraciones (ADR-0198) presentaban sus keys de forma distinta: SimpleAPI con siete columnas y TUU
solo con «Configurada» o «Sin API key».

## Decisión

- Ambas tablas muestran identificador (Etiqueta o Proveedor), **API key** enmascarada, **Estado** y
  **Consumo** del mes. En TUU la sección va al final, después de la sincronización.
- SimpleAPI deja de mostrar Cupo, Último uso y Último error. El API los sigue enviando y la rotación por
  cupo no cambia.
- `terminal-providers/` agrega dos campos de solo lectura: `masked_key` (`••••-` más los últimos 4
  caracteres; `null` sin key o si no se puede descifrar) y `used_this_month`.
- `used_this_month` cuenta las respuestas de TUU guardadas (`TerminalSyncPayload`) desde el día 1.

## Consecuencias

- Un reintento reemplaza las respuestas de la ejecución, así que el consumo cuenta solo el último intento y
  puede ser menor que las llamadas reales. Una cifra exacta exigiría registrar cada llamada.
- La pantalla ya no indica por qué una key de SimpleAPI dejó de usarse.

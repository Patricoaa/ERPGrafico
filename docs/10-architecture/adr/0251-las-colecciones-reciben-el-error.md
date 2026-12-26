---
id: 0251
title: Las colecciones reciben el error, no un booleano
status: Accepted
date: 2026-12-26
author: core-team
---

# 0251 — Las colecciones reciben el error, no un booleano

## Contexto

`Collection.View` elige el mensaje de fallo según la causa: sin conexión, sin permiso, no encontrado o servidor (`loadErrorCopy`, P2-15 de la auditoría UI/UX). Pero `CollectionSource.error` era `unknown` y 51 listas pasaban `isError`. Con un booleano no hay causa, así que todas mostraban el mensaje genérico y nada lo advertía.

## Decisión

`CollectionSource.error` es `Error | null`. Los hooks de listas exponen el `error` de la consulta y la pantalla lo pasa tal cual. Si filtra en el cliente, pasa `filas.length === 0 ? error : null`, con las filas **sin filtrar**, para que un filtro sin resultados no se lea como fallo.

## Consecuencias

- Pasar `isError` ya no compila.
- Los hooks conservan `isError` para quien solo necesita saber si falló.

## Alternativas descartadas

- **Mantener `unknown` y corregir las listas:** la siguiente lista podría repetir el fallo sin que nada lo detecte.
- **Una regla de ESLint:** el tipo da el mismo control sin mantener una regla.

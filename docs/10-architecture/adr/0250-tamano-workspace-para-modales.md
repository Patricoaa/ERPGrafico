---
id: 0250
title: Tamaño `workspace` para configuración, perfil y analítica
status: Accepted
date: 2026-12-26
author: core-team
---

# 0250 — Tamaño `workspace` para configuración, perfil y analítica

## Contexto

Configuración Global y Perfil ocupan casi toda la pantalla con las mismas clases copiadas en cada archivo. La analítica, que también tiene riel y contenido denso, usaba `2xl` y el 80 % del alto.

## Decisión

`BaseModal` suma `size="workspace"`: toda la pantalla menos 1 rem, hasta 1600 px de ancho. Lo usan Configuración Global, Perfil, la analítica de las colecciones (`Collection.Analytics`) y el análisis de un producto. El contenido llena el alto del modal; no fija uno propio en `vh`.

## Consecuencias

- Cambiar esa medida se hace en un solo lugar.
- Las configuraciones por módulo (Ventas, Compras, Inventario, RR. HH., Contabilidad) siguen en 1200 px.

## Alternativas descartadas

- **Usar `full`:** es 98 vw × 95 vh, sin tope de ancho; en monitores grandes estira los gráficos y no coincide con los otros modales.
- **Copiar las clases en la analítica:** serían cuatro copias de la misma medida.

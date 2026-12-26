---
id: 0243
title: Las pestañas tiñen solo la barra; el texto usa `foreground`
status: Accepted
date: 2026-12-25
author: frontend-team
---

# 0243 — Pestañas: la tinta CMYK solo en la barra

**Enmienda:** ADR-0076 (tintas CMYK como decoración de navegación) y ADR-0157 (placa K). **Origen:** hallazgo P1-5 de la auditoría UI/UX del 2026-12-24, épica #873.

## Contexto

`CMYK_ACCENT` asignaba por posición una tinta al texto de la pestaña activa y de la pestaña en hover. La tercera pestaña (amarillo) mide **1,36:1** como texto (mínimo 4,5:1) y el cian y el magenta también fallan sobre fondo claro; `color-system.md` ya advierte que cian y amarillo no sirven como texto. Además, el color cambia sin significado: la misma sección es cian en una pantalla y magenta en otra.

## Decisión

- La tinta por posición (cian, magenta, amarillo, K) se **mantiene**, pero solo en la barra de la pestaña (subrayado o franja inferior).
- El texto de la pestaña usa siempre `foreground` (activo, hover y abierto); el estado activo se distingue por peso y barra.
- `CMYK_ACCENT` conserva las claves `text`, `activeText`, `openText` y `hoverText` para no romper a quienes las usan (`TabBar`, `ViewTabs`), pero valen `foreground` en las cuatro posiciones.

## Consecuencias

- El contraste del texto de una pestaña ya no depende de su posición.
- La marca visual de las tintas no cambia en la barra.
- Una prueba (`TabBar.accent.test.tsx`) impide volver a teñir el texto.
- Los anillos y marcas del riel que usen otra rama de `CMYK_ACCENT` no cambian.

---
id: 0236
title: Franja de tarjeta solo con imagen, rojo como excepción y foco inicial del drawer
status: Proposed
date: 2026-12-20
author: fullstack-team
---

# 0236 — Franja de tarjeta solo con imagen, rojo como excepción y foco inicial del drawer

## Contexto

La crítica de interfaz de 2026-12-19 encontró: ~80 px de icono genérico sobre cada tarjeta de OT,
productos y empleados; todos los egresos de Tesorería en rojo, aunque un egreso no es una falla; el
menú «Acciones» mostrando su tooltip al abrir un documento (recibía el foco inicial); y campos de
formulario solapados a 390 px.

## Decisión

- `EntityCard.Media` dibuja la franja de 80 px solo con foto o avatar. Sin ellos es una fila compacta
  (`data-media="row"`) con el icono, el badge y la nota al pie. Vale para toda entidad con
  `media.placement: "top"`. Enmienda a ADR-0093.
- En las tarjetas de movimientos de tesorería el egreso es neutro; la dirección la dice el icono.
- `Drawer` pone el foco inicial en su título. Un campo con `autoFocus` conserva el suyo.
- `FormGrid` de 4 columnas pasa a 2 columnas desde 22 rem de contenedor (antes `@xs`, 20 rem).
  Enmienda a ADR-0172.

## Consecuencias

- En una grilla de catálogo con fotos parciales, las tarjetas sin foto tienen el contenido arriba y
  espacio libre abajo, porque la fila iguala alturas.
- Un contenedor entre 320 y 352 px apila los campos en una columna.

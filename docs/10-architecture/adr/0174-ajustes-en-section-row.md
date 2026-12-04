---
id: 0174
title: Los ajustes con autosave usan Section.Row; los formularios usan Section.Header
status: Proposed
date: 2026-12-04
author: core-team
---

# 0174 — Ajustes en `Section.Row`

## Contexto

`component-section.md` pedía no forzar `Section.Row` en formularios con inputs, pero las vistas de ajustes ya migradas (Ventas, RCV, Tesorería, Documentos, DTE, RRHH) usan una fila por ajuste con el input en `control`. La regla y el código se contradecían. Además, un control ancho comprime el título cuando la vista es angosta.

## Decisión

- **Ajustes** (clave–valor con autosave): `Section` + `Section.Row` con el control en `control`.
- **Formularios** de alta o edición: `Section.Header` + formulario propio (`FormStack` / `FormGrid`, ADR-0172).
- `Section.Row` gana `stackControl?: boolean` para controles anchos: apila título y control bajo `@md` mediante container query. Es opcional; las filas existentes no cambian.
- Los selectores usados como `control` de una fila van en `variant="inline"` y reciben `ariaLabel`; `AdvancedContactSelector` gana además `clearable` para poder quitar la selección. Ambas props son opcionales.
- Excepción: el modal de política de aprobación (5 campos) usa filas para igualar la vista que lo abre.

## Consecuencias

La configuración global se migra a filas por fases (`docs/superpowers/specs/2026-12-04-settings-section-rows-design.md`).

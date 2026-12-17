---
id: 0231
title: Tamaño 3xl de modal
status: Proposed
date: 2026-12-17
author: fullstack-team
---

# 0231 — Tamaño 3xl de modal

## Contexto

El asistente de la OT lleva un riel de etapas, el formulario y un panel de información. Con `2xl` (1400 px) el centro queda estrecho; `full` cambia además el alto y llega al borde de la pantalla.

## Decisión

`BaseModal` admite `size="3xl"`: hasta 1600 px, dejando 1 rem de margen. No fija el alto.

## Consecuencias

`component-modal.md` lista el tamaño. `formModalSize` no lo asigna por sí solo.

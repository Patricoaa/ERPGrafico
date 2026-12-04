---
id: 0175
title: Autosave — ediciones en vuelo, datos del servidor y validación por esquema
status: Proposed
date: 2026-12-04
author: core-team
---

# 0175 — Autosave: ediciones en vuelo y datos del servidor

## Contexto

`useAutoSaveForm` ([ADR-0011](0011-centralized-autosave-for-settings-panels.md)) perdía lo editado
mientras un guardado estaba en curso, pese a que el contrato prometía reenviarlo. Además, varias vistas
recargaban el formulario con cada respuesta del servidor (pisando lo no guardado) y enviaban valores que
su esquema rechaza.

## Decisión

1. Lo editado durante un guardado queda sucio y se reenvía, también si el guardado falla, si la vista se
   cierra o si `enabled` pasa a `false`.
2. Las recargas desde el servidor usan `form.reset(values, { keepDirtyValues: true })`. El hook ignora los
   avisos de campos que quedan iguales a su base cuando no hay nada pendiente: no son ediciones.
3. El hook exporta `zodValidate(schema)` para no enviar lo que el esquema rechaza.

## Consecuencias

- Una vista con restricciones en su esquema deja de guardar mientras un valor no las cumpla y muestra el
  motivo en el indicador de estado.
- El hook lee `form.control._defaultValues` (API interna de react-hook-form): las pruebas del hook cubren
  el comportamiento ante una actualización de la librería.

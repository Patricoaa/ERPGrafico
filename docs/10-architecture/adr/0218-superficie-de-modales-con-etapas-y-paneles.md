---
id: 0218
title: Superficie de los modales con etapas o con marco de paneles
status: Proposed
date: 2026-12-13
author: core-team
---

# 0218 — Superficie de los modales con etapas o con marco de paneles

## Contexto

`DialogContent` pinta `bg-background`, pero el riel de pasos y `DrawerLayout` pintan `bg-card`. Los modales que los usan se veían en dos colores: cabecera y pie de uno, cuerpo de otro. Entre los asistentes no había regla: unos pedían `cardSurface` y otros no.

## Decisión

- `BaseModal` con `variant="wizard"` usa `bg-card`. `GenericWizard` usa siempre esa variante, también en su pantalla de éxito.
- Un modal cuyo cuerpo es un `DrawerLayout` declara `className="bg-card"`.
- Se retira la prop `cardSurface` de `GenericWizard`: ya no tiene efecto propio.
- El resto de los modales sigue en `bg-background`.

## Consecuencias

- Cambia la API pública de `GenericWizard`. Un asistente nuevo nace con la superficie correcta.
- Un modal nuevo con `DrawerLayout` debe declarar la clase; ningún control automático lo comprueba.

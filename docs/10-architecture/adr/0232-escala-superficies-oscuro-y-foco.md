---
id: 0232
title: Escala de superficies del modo oscuro y anillo de foco opaco
status: Proposed
date: 2026-12-19
author: fullstack-team
---

# 0232 — Escala de superficies del modo oscuro y anillo de foco opaco

## Contexto

En modo oscuro el riel, la barra de trabajo, la pestaña activa y el contenido tenían luminosidades entre 0,13 y 0,16: contrastaban 1,01:1 y no se distinguían. El anillo de foco ya traía transparencia en el token (`--ring`, `--color-ring`) y los componentes le aplicaban otra (`ring-ring/30`, `/50`), hasta quedar en 1,3:1.

## Decisión

- `.dark` escalona las superficies: riel 0,12 · fondo 0,17 · tarjeta 0,21 · flotante 0,245. `muted` pasa a 0,27, `secondary`/`accent` a 0,29 y `muted-foreground` a 0,68.
- `info` (0,62) y `destructive` (0,65) se aclaran en `.dark` para leerse como texto sobre la tarjeta; `info-foreground` pasa a tinta oscura.
- `--ring` y `--color-ring` son opacos en ambos temas. La intensidad la decide cada componente con su modificador.
- El riel lleva un borde derecho y `DashboardShell` ofrece «Saltar al contenido» como primer foco.

`surface-elevation.contract.test.ts` protege el orden, la separación y el contraste.

## Consecuencias

- El texto sobre rellenos `info` en oscuro pasa de claro a oscuro, como ya ocurría con `destructive`.
- El foco se ve más en toda la aplicación, también en modo claro.
- El contraste entre fondos casi negros sigue siendo bajo en términos WCAG (1,15:1); el borde del riel completa la separación.

## Alternativas consideradas

- Subir la tarjeta solo a 0,18: deja 1,08:1, casi imperceptible.
- Separar solo con bordes: no resuelve la pestaña activa.

## Referencias

`docs/20-contracts/color-system.md` §5 · ADR-0070 · ADR-0101

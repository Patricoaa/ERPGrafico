---
id: 0185
title: ESLint sin advertencias
status: Accepted
date: 2026-12-07
author: core-team
---

# 0185 — ESLint sin advertencias

## Contexto

El frontend acumulaba cientos de advertencias de ESLint (issue #495). Se bajaron por fases con un trinquete
que comparaba el censo por carpeta y regla con una línea base. Al llegar a cero, la línea base sobra.

## Decisión

1. `npm run lint` ejecuta ESLint con `--max-warnings 0`; el paso «Lint» del CI lo usa.
2. Se eliminan `lint:ratchet`, la línea base y su módulo y test. La allowlist `no-unsafe` ya se había retirado.
3. `no-explicit-any` es `error` en todo el código; los tests siguen exentos.
4. Las reglas propias pueden seguir en `warn`: con cero advertencias permitidas bloquean igual.
5. En `GOVERNANCE.md`, G1, G4, G19 y G32 pasan a `verificada`. Los controles de G19 y G32 son heurísticos.

## Consecuencias

- Ninguna advertencia nueva entra a master.
- Actualizar ESLint o un plugin puede romper el CI por una regla nueva: se corrige o se decide la regla en
  la misma PR.
- Una excepción legítima necesita `eslint-disable` con motivo, o cambiar la regla.

## Alternativas consideradas

- Mantener el trinquete con base vacía: más piezas para el mismo efecto.
- Subir todas las reglas a `error`: equivalente en CI y obliga a repetirlo con cada regla nueva.

## Referencias

- Issue #495
- ADR-0182, ADR-0184

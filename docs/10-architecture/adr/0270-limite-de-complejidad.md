---
id: 0270
title: Límite de complejidad por función, con las excepciones actuales congeladas
status: Proposed
date: 2026-12-29
author: core-team
---

# 0270 — Límite de complejidad por función

**Relacionado:** issue #991, épica #997. **Añade la regla G63** a GOVERNANCE.

## Contexto

La complejidad media del backend baja, pero nada impedía que una función concreta siguiera creciendo: el checkout de notas pasó de 36 a 57 en dos meses y el rendimiento de producción nació con 88 (medido con radon, que cuenta más que Ruff).

## Decisión

1. Una función nueva no puede superar la complejidad ciclomática **15 en el backend** (Ruff `C901`) ni **25 en el frontend** (regla `complexity` de ESLint, que también cuenta `?.`, `??` y las condiciones del JSX).
2. Las que ya lo superan quedan en `complexity-baseline.json` con su valor, que solo puede bajar: 60 de 2.249 funciones en el backend y 125 de 15.223 en el frontend.
3. El control es bloqueante, ignora `noqa` y `eslint-disable`, y falla si la herramienta de medición falla.
4. Bajar el valor de una excepción no es obligatorio en la PR que la simplifica (solo avisa). Sí lo es retirarla de la lista cuando ya cumple el límite.

## Consecuencias

- Modificar una función de la lista exige no empeorarla; no obliga a dividirla.
- Mover una función de archivo exige correr `--update`.
- El límite no mide tamaño ni acoplamiento: una función larga pero lineal pasa.

## Alternativas consideradas

- Activar `C901` y `complexity` con excepciones en línea (`noqa`): permite que lo exceptuado siga creciendo.
- Supresiones masivas de ESLint: cuentan infracciones por archivo, no el valor de cada función.
- Un límite más estricto (10 y 20): 145 y 191 excepciones, sin cambiar lo que se busca evitar.

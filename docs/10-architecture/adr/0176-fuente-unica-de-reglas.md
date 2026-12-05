---
id: 0176
title: Fuente única de reglas, con estado y control
status: Accepted
date: 2026-12-05
author: core-team
---

# 0176 — Fuente única de reglas, con estado y control

## Contexto

Las reglas se repetían en `CLAUDE.md`, `docs/README.md` y `GOVERNANCE.md`. Una revisión del 2026-12-04
encontró que la mayoría de lo declarado obligatorio no lo comprueba ningún control, que algunas reglas
las contradice el código de forma amplia y que se anunciaban controles que no existen. Un agente que lee
eso supone una protección que no hay.

## Decisión

1. `docs/90-governance/GOVERNANCE.md` es la fuente única. Cada regla es una fila
   `| ID | Inv | Regla | Estado | Control |`.
2. `Estado` es `verificada` (un control automático la comprueba y bloquea) o `sin-verificar`. El estado
   no cambia la obligatoriedad: una regla `sin-verificar` sigue vigente.
3. Los objetivos que el código todavía no cumple viven en `docs/90-governance/objectives.md` y no
   bloquean.
4. Los números son permanentes y no se reutilizan. Se agregan G57 (invariante 6, importar compartidos
   por barrel) y G58 (invariante 12, cambios de contrato con ADR), que no tenían regla propia.
5. `backend/core/tests/test_rules_registry.py` (`ci_gate`) exige identificadores únicos, que toda regla
   `verificada` apunte a un archivo existente, que estén marcadas las 14 invariantes y que ningún número
   desaparezca sin registro.
6. La invariante 9 deja de exigir `schema.ts` (pasa a objetivo con G33).

## Reglas retiradas

| Número | Decía | Motivo |
|--------|-------|--------|
| G2 | Preferir `type` a `interface` | El código usa `interface` unas tres veces más. |
| G28 | Los hooks no exponen `error` | Unos 122 retornos lo exponen y es útil para la vista. |
| G37 | Hooks globales solo con 3 features consumidoras | Unos 20 de 35 no lo cumplen; no aporta control. |
| G50 | No referenciar `BUSINESS_STATES.md` | El archivo ya no existe. |

También se quitan de `GOVERNANCE.md` cuatro controles que se declaraban y no existen: hook pre-commit,
ejecución de mypy, detector general de deriva entre backend y frontend, y aviso automático por documentos
antiguos. El equipo de seguridad y la doble aprobación se reemplazan por la revisión del dueño del
repositorio.

## Reglas reescritas según la práctica

G3 (sin exigir ADR), G7 (sin prohibir el sufijo `Type`), G10 (carpetas por dominio, no «en singular»),
G16 (grilla de 4 pt, no 8), G22 (cuándo sí se modifica `components/ui/`), G40 (basta el permiso por
defecto), G52 (declara el mínimo que CI exige hoy), G55.

## Consecuencias

- El control declarado se puede comprobar; que cubra toda la regla sigue siendo revisión humana.
- Promover una regla a `verificada` es cambiar su estado y apuntar al control.
- La entrada común de todos los agentes es `AGENTS.md`, que `CLAUDE.md` importa. Es la única copia de las
  invariantes y un test exige que sea literal; `docs/README.md` queda como única tabla de enrutamiento.

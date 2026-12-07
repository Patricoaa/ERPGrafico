---
id: 0182
title: Sufijos semánticos para componentes sin surface
status: Accepted
date: 2026-12-06
author: core-team
---

# 0182 — Sufijos semánticos para componentes sin surface

## Contexto

`naming-conventions.md` §1.2 regla 3 dice que un componente sin surface propia puede llevar un «nombre
semántico puro», pero la regla ESLint `naming/component-suffix` (G11, I11) exigía igualmente uno de la
lista de sufijos. El resultado eran 19 advertencias (issue #495) sobre componentes bien nombrados
(`PartnerChoice`, `AmountCell`, `AccountRow`…), y la única salida era renombrarlos por cumplir la regla, no
por claridad.

## Decisión

1. Se añaden once sufijos a la lista autorizada, todos para componentes **sin surface**: `Choice`, `Cell`,
   `Row`, `List`, `Toolbar`, `EmptyState`, `Badge`, `Link`, `History`, `Screen`, `Stepper`.
2. `eslint-rules/component-naming-suffix.mjs` y la tabla de `naming-conventions.md` §1.1 reflejan la misma
   lista. El sufijo sigue describiendo lo que el componente renderiza (I11); no habilita nombres
   arbitrarios.
3. `Badge` no sustituye a `StatusBadge`: los estados se siguen pintando solo con `StatusBadge` (I7).
4. Tres componentes se renombraron porque ningún sufijo nuevo los describe: `DocumentTotalsBox` →
   `DocumentTotalsSummary`, `POSLiveTime` → `POSLiveTimeInfo`, `ProductDrawerById` → `ProductByIdDrawer`
   (renderiza un Drawer).
5. La regla solo revisa nombres en PascalCase: los exports en lowerCamelCase son funciones auxiliares.

## Consecuencias

- Desaparecen las 19 advertencias de `naming/component-suffix` sin renombrar ~60 archivos.
- La lista es más larga. Un sufijo nuevo requiere ADR, como cualquier cambio de contrato (I12).
- Riesgo: que `Row` o `List` se usen para componentes que sí renderizan una surface. La revisión de PR y la
  regla 1 y 2 de §1.2 (si renderiza `Drawer`/`Modal`, el sufijo es el de la surface) siguen mandando.

## Alternativas consideradas

- Renombrar los 19 componentes con sufijos existentes (`PartnerChoice` → `PartnerSelector`…): cambia el
  significado de nombres que hoy son precisos y toca ~60 archivos.
- Quitar la regla de `warn`: pierde el control para los casos que sí son errores.

## Referencias

- `docs/90-governance/naming-conventions.md` §1.1 y §1.2
- `docs/90-governance/GOVERNANCE.md` G11 (I11)
- Issue #495

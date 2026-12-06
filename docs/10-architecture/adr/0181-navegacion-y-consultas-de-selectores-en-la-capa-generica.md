---
id: 0181
title: Navegación y consultas de selectores en la capa genérica
status: Proposed
date: 2026-12-05
author: core-team
---

# 0181 — Navegación y consultas de selectores en la capa genérica

## Contexto

La capa genérica no debe importar features (ADR-0180). Dos grupos de imports iban en esa dirección: el
árbol de navegación de los módulos inactivos, que el riel arma con las pestañas de ocho features, y las
consultas de solo lectura de los selectores de `components/selectors`.

## Decisión

- Las definiciones de navegación viven en `lib/navigation/<módulo>.ts`. `features/<módulo>/navigation.ts`
  las reexporta y sigue siendo la entrada para el código de la feature y de `app/`.
- Las consultas que usa un selector viven en `/hooks`: cuentas, contactos, productos, categorías,
  bodegas, órdenes de venta, órdenes de trabajo, usuarios y grupos. La feature las reexporta por su
  barrel. Las claves de consulta compartidas están en `lib/lookup-query-keys.ts` o en el propio hook.
- En categorías y bodegas solo se mueve la lectura (`useCategoryList`, `useWarehouseList`).
  `useCategories` y `useWarehouses` siguen en inventario y le añaden las mutaciones.

## Consecuencias

- Esas consultas dejan de ser propiedad de una sola feature: un cambio de endpoint se hace en `/hooks`.
- Las reglas de paginación se aplican a los hooks movidos; el resto de `hooks/` sigue sin ellas.
- `useUserSearch` conserva la petición que hacía antes, con los filtros anidados bajo `params`.

## Alternativas consideradas

- **Inyectar los datos en cada selector:** obliga a cambiar todos sus consumidores.
- **Mover los selectores a sus features:** crea dependencias entre features, varias contra el orden
  declarado en ADR-0180.

## References

- Issue #496.
- [ADR-0180](0180-trinquete-de-ciclos-de-importacion.md).
- [module-layout-navigation.md](../../20-contracts/module-layout-navigation.md).

---
id: 0181
title: La capa genérica deja de importar features (F3 de #496)
status: Accepted
date: 2026-12-05
author: core-team
---

# 0181 — La capa genérica deja de importar features (F3 de #496)

## Contexto

La capa genérica (`components`, `hooks`, `contexts`, `lib`, `types`) no debe importar features (ADR-0180).
La lista `upward` tenía 36 imports: el árbol de navegación de los módulos inactivos, las consultas de
solo lectura de los selectores y una docena de casos sueltos. F3 la deja en cero.

## Decisión

- Las definiciones de navegación viven en `lib/navigation/<módulo>.ts`. `features/<módulo>/navigation.ts`
  las reexporta y sigue siendo la entrada para el código de la feature y de `app/`.
- Las consultas que usa un selector viven en `/hooks`: cuentas, contactos, productos, categorías,
  bodegas, órdenes de venta, órdenes de trabajo, usuarios y grupos. La feature las reexporta por su
  barrel. Las claves de consulta compartidas están en `lib/lookup-query-keys.ts` o en el propio hook.
- En categorías y bodegas solo se mueve la lectura (`useCategoryList`, `useWarehouseList`).
  `useCategories` y `useWarehouses` siguen en inventario y le añaden las mutaciones.

- Piezas que eran genéricas de hecho bajan a la capa genérica y la feature las reexporta: `authApi`
  (`hooks/authApi.ts`), `useCompanyBranding` y su tipo (`hooks/`, `types/branding.ts`), las preferencias
  de usuario (`hooks/userPreferencesApi.ts`), la consulta de periodo cerrado (`hooks/periodClosedApi.ts`),
  `useVariants`, `TREASURY_ACCOUNTS_KEYS`, el view-model de la tarjeta de producto (`product-card-model.ts`)
  y los esqueletos del POS (`components/shared/POSSkeletons.tsx`). La feature `search` entera pasa a
  `hooks/useUniversalSearch.ts` y `hooks/searchApi.ts`: solo la usaba la capa genérica.
- `CostCalculatorModal` pasa a `features/inventory/components`; `DashboardShell` lo sigue cargando con
  `dynamic`.
- Los selectores cargan con `lazy` los drawers y el wizard que abren (`CategoryDrawer`, `ContactDrawer`,
  `WorkOrderWizard`); un import dinámico no es una arista de ejecución.
- La insignia de tareas pendientes y el lector de códigos del shell se cablean en
  `app/(dashboard)/DashboardChrome.tsx`; `DashboardShell` recibe `pendingTasksCount` por prop.

## Resultado

Archivos en ciclo de ejecución: 732 → 278. La lista `upward` queda vacía; `design-cycle`, 3.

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

---
id: 0183
title: Layout y margen único de páginas de módulo (PageContainer como única fuente de padding exterior)
status: Accepted
date: 2026-12-07
author: core-team
---

# 0183 — Layout y margen único de páginas de módulo (`PageContainer`)

**Enmienda:** [module-layout-navigation.md](../../20-contracts/module-layout-navigation.md) (§3 y §5), [density-system.md](../../20-contracts/density-system.md) (nueva §«Margen exterior de página»), [component-skeleton.md](../../20-contracts/component-skeleton.md) (regla de `PageLayoutSkeleton` en `loading.tsx`) y [component-contracts.md](../../20-contracts/component-contracts.md) (entrada de `PageContainer`). **Relacionado:** ADR-0142 (escala y densidad), ADR-0172 (ritmo único de formularios).

## Contexto

Un inventario sobre las 159 rutas de `frontend/app/(dashboard)/` (91 páginas reales y 68 redirecciones) y los 15 layouts de módulo detectó consenso implícito en la mayoría del sistema, roto por cuatro fuentes concretas de deriva:

1. **Layouts de módulo (`layout.tsx`):** 13 de 15 módulos envuelven a `children` en `<PageContainer className="flex flex-col">` seguido de `<div className="flex-1 min-h-0 flex flex-col">{children}</div>`. Las excepciones son `security/layout.tsx` (`<PageContainer>` sin `className="flex flex-col"` ni wrapper flex, lo que deja el contenedor como `display: block`) y `profile/layout.tsx` (`return children`, sin `<PageContainer>`).
2. **Margen exterior (`p-8 pt-6` = 24 px arriba, 32 px lados/abajo con `--k = 1`):** aunque `PageContainer` declara encapsular el padding definido en Capa 20, ningún contrato de Capa 20 fijaba ese valor ni prohibía sobrescribirlo o duplicarlo. En consecuencia:
   - `/profile/*` queda con `0 px` de padding exterior al renderizarse como ruta porque `ProfileView` asumía el margen de `ProfileSettingsModal`.
   - `/finances/analysis/bi`, `/finances/analysis/ratios` (`AnalysisDashboard`) y `/finances/statements/[statement]` (`FinancialStatementsReport`) montan un segundo `<PageContainer>` dentro del `PageContainer` de `finances/layout.tsx`, duplicando el margen vertical (`pb-8` dos veces).
   - `/treasury/operaciones/accounts`, `/treasury/operaciones/methods` y `/settings/workflow/*` omiten `mt-0` en `<TabsContent>`, heredando `mt-2` (8 px) de `components/ui/tabs.tsx`.
   - Varias vistas agregan márgenes/paddings manuales en su raíz o primer contenedor: `pt-4` en `UsersSettingsClientView`, `pt-2` en `EntriesClientView` y `CardChargesView` / `BankCenterDashboard`, `mt-2` en `CreditPortfolioClientView` (solo en `history`), `p-4` en `BankCenterAllDashboard` y en `overview` de `BankCenterDashboard`, `div.shrink-0` vacío + `gap-6` en `BudgetVarianceReport`, `p-8` en `inventory/products/custom-fields`, y `pt-8` en el estado vacío de `AccountingClosuresClientView`.
3. **Skeletons de ruta (`loading.tsx`):** `PageLayoutSkeleton` aplica `p-4` interno y `TreasuryFallback` aplica `p-4` dentro de `<PageContainer>`, desplazando el contenido 16 px respecto a la vista cargada (`(dashboard)/loading.tsx` tampoco monta `<PageContainer>`).

## Decisión

### 1. Contenedor de módulo obligatorio (`layout.tsx`)

Todo layout raíz de módulo en `frontend/app/(dashboard)/[module]/layout.tsx` **debe** seguir la estructura única:

```tsx
<PageContainer className="flex flex-col">
  <[Module]Header />
  <div className="flex-1 min-h-0 flex flex-col">
    {children}
  </div>
</PageContainer>
```

(Opcionalmente envuelto en `<ModuleGuard>` cuando el módulo declara permiso de acceso.)

- `security/layout.tsx` y `profile/layout.tsx` adoptan esta estructura (`profile/layout.tsx` sin header de módulo propio).
- Sub-layouts internos opcionales (como `finances/partners/layout.tsx`) pueden actuar como pass-through, pero nunca re-envolver en `<PageContainer>`.

### 2. Fuente única del margen exterior (`PageContainer`)

- El margen exterior estándar de toda página del dashboard es el de `PageContainer` (`p-8 pt-6`: **24 px** arriba y **32 px** izquierda/derecha/abajo con `--k = 1`, escalado por `--u`).
- **Prohibido anidar `<PageContainer>`** dentro de una vista hija, reporte o modal/wizard (solo lo usan los `layout.tsx` de módulo y las pantallas raíz bajo `(dashboard)/` sin layout de módulo propio, como `DashboardPageClient` y `(dashboard)/loading.tsx`).
- **Prohibido añadir márgenes o paddings exteriores propios** (`p-*`, `pt-*`, `px-*`, `py-*`, `mt-*`) en el contenedor raíz de `page.tsx`, `*ClientView`, `*Report` o `*Dashboard` para desplazar la vista respecto al borde de `PageContainer`.
- Todo `<TabsContent>` usado como conmutador de ruta/sección **debe** declarar `mt-0` para neutralizar el `mt-2` por defecto de `components/ui/tabs.tsx`.
- Un `<PageHeader />` (que retorna `null` y solo sincroniza el header del shell) **no** se envuelve en un `<div className="shrink-0">` dentro de un contenedor con `gap-*` o `space-y-*`, pues crea un nodo vacío que introduce un salto vertical fantasma.

### 3. Alineación de `loading.tsx` y `PageLayoutSkeleton`

- `PageLayoutSkeleton` (y cualquier fallback de `<Suspense>` dentro de `layout.tsx`, como `TreasuryFallback`) no añade `p-4` exterior: hereda el margen del `<PageContainer>` del módulo.
- `(dashboard)/loading.tsx` envuelve su `<PageLayoutSkeleton>` en `<PageContainer>` porque `(dashboard)/layout.tsx` no lo provee.

### 4. Prueba de contrato

Se agrega `frontend/lib/__tests__/page-layout.contract.test.ts` para verificar de forma automática:

1. Todo layout de módulo (`app/(dashboard)/<módulo>/layout.tsx`) usa `<PageContainer className="flex flex-col">` y envuelve `{children}` en un contenedor flex (`flex-1 min-h-0 flex flex-col`).
2. Ninguna vista bajo `features/` o `app/(dashboard)/<módulo>/` vuelve a renderizar `<PageContainer>`.
3. Ningún `<TabsContent>` de las vistas migradas omite `mt-0`.

## Consecuencias

- Las 91 páginas reales del dashboard comparten exactamente la misma geometría exterior (`24 px` arriba, `32 px` lados/abajo con `--k = 1`) y la misma cadena de altura flex (`flex-1 min-h-0 flex flex-col`) para que las tablas de `Collection` hagan scroll interno consistente.
- `ProfileView` y `FinancialStatementsReport` mantienen su funcionamiento intacto cuando se montan dentro de modales/wizards (`ProfileSettingsModal` aporta `p-4 sm:p-8` vía `DrawerLayout`; `FiscalYearClosingWizard` aporta `p-4`).
- `PageLayoutSkeleton` deja de provocar un desplazamiento horizontal/vertical de 16 px al terminar la transición de carga.

## Alternativas consideradas

- **Normalizar en `p-4` o `p-6` en lugar de `p-8 pt-6`:** descartada; ~71 de 91 páginas reales ya usan `p-8 pt-6` sin ajustes locales, por lo que estandarizar el valor vigente minimiza cambios visuales en todo el ERP.
- **Permitir que cada reporte defina su propio `PageContainer` con overrides (`px-0 pt-2`):** descartada; fue la causa directa de los paddings duplicados y las diferencias entre módulos.

## Referencias

- [module-layout-navigation.md](../../20-contracts/module-layout-navigation.md)
- [density-system.md](../../20-contracts/density-system.md)
- [component-skeleton.md](../../20-contracts/component-skeleton.md)
- [component-contracts.md](../../20-contracts/component-contracts.md)

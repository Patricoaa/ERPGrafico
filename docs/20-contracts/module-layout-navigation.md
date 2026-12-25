---
layer: 20-contracts
doc: module-layout-navigation
status: active
owner: frontend-team
stability: stable
last_review: 2026-12-07
---

# Contrato: Layout y Navegación Dinámica por Módulo

Este contrato define el patrón estándar para la estructura de carpetas, navegación de tabs/breadcrumbs y gestión de layouts en el **App Router de Next.js**. Reemplaza el antiguo patrón monolítico basado exclusivamente en `?view=`.

## 1. Estructura de Archivos del Módulo

Cada módulo en `app/(dashboard)/[module]/` DEBE seguir esta estructura:

```
[module]/
├── layout.tsx             # Server Component: Define el contenedor y el Header
├── [Module]Header.tsx     # Client Component: Lógica de tabs y breadcrumbs
├── page.tsx               # Server Component: Redireccionador de compatibilidad
└── [view]/
    └── page.tsx           # Server Component: Punto de entrada físico de la vista
```

## 2. El Componente Header (`[Module]Header.tsx`)

Es el cerebro de la navegación del módulo. Debe ser un **Client Component** que consuma el estado de la URL y **publique** la navegación vía `<PageHeader navigation={...} />` (→ `HeaderProvider`). No la renderiza: desde ADR-0079 la renderiza el sidebar del shell (§2.1).

### Responsabilidades:
- **Detección de Segmentos**: Usar `usePathname()` para identificar en qué vista física se encuentra el usuario.
- **Mapeo de Tabs**: Transformar el segmento de la URL (ej. `/sales/terminals`) en el valor activo del tab (ej. `pos`).
- **Gestión de Breadcrumbs**: Configurar el objeto `navigation` para el `PageHeader` inyectando el `moduleName`.
- **Sub-tabs**: Declarar `subTabs` (hasta 3 niveles: `tabs → subTabs → subTabs`).

### Ejemplo de Contrato de Navegación:
```tsx
const navigation = {
    moduleName: "Ventas",          // título del panel del sidebar
    moduleHref: "/sales",
    tabs: [...],                   // ítems / grupos del panel
    activeValue: currentSegment,   // nivel 1 activo
    subActiveValue: searchParams.get('tab'), // nivel 2 activo
    breadcrumbs: [...],            // opcional: se muestran en la topbar tras el título
}
```

### 2.1 Renderizado en el shell (ADR-0162, sustituye ADR-0079 §1 y enmienda 1.6)

`DashboardShell` = **panel único de navegación** (`ModuleSidebarPanel`, 224px, siempre visible ≥ md; drawer en móvil) + columna de contenido (barra de trabajo + página). No hay riel de iconos: el panel lista todos los módulos como primer nivel y despliega debajo sus vistas. **Todas** las filas de módulo son **acordeones** (`expanded` / `aria-expanded`) y ninguna redirige; solo una está abierta a la vez: el activo arranca abierto y usa el `navigation` publicado por su `[Module]Header`; los inactivos usan el árbol derivado por `module-nav-fallback.ts` de las constantes `*_TABS` (Enmienda 1 de ADR-0162). Sólo las vistas bajo el módulo son enlaces.

| `navigation` | Vistas bajo cada módulo |
|---|---|
| tab sin `subTabs` | ítem plano |
| tab con `subTabs` | grupo colapsable (abierto si contiene la vista activa) |
| `subTabs` de nivel 3 | ítems anidados; activo por `pathname` (sin query) |
| grupo con un único hijo visible | se aplana: un ítem con label/ícono del padre |
| `permission` sin acceso en un tab | se oculta el tab y se promueven sus hijos visibles |
| `tabs: []` (dashboard) | sin vistas anidadas; la fila del módulo sigue siendo un acordeón sin redirección |

Reglas de activo: nivel 1 por `activeValue`, nivel 2 por `subActiveValue` (solo bajo el tab activo), nivel 3 por `pathname`. `ModuleNavTree` añade `renderDepth` para sangrar sin alterar esa resolución y `embedded` para no anidar `<nav>`.

**Colapso (ADR-0235).** El panel parte contraído a `w-14` y se alterna con su botón o Ctrl/⌘ B; cada módulo abre entonces sus vistas en un panel flotante. Las etiquetas cortas viven en `components/layout/rail-labels.ts`.

La cabecera del panel muestra el **logo de la empresa centrado** (`useBranding`); sin logo, muestra centrado el **nombre de la empresa** (`trade_name || name`) como fallback, con tooltip para el texto truncado. Enlaza al inicio de la persona, que `getHomeUrl` elige según sus permisos (ADR-0242). No hay bloque fijo superior: Buscar (Ctrl+K), Calculadora de Costos, Bandeja de entrada y la configuración del módulo viven en el **extremo derecho de la barra de pestañas** (`WorkspaceTools`, ADR-0162 Enmienda 5), también en móvil. Los cuatro abren modales: buscador y bandeja `md`, calculadora `2xl`, configuración la publica el header del módulo. El pie reúne **Punto de Venta**, **Configuración global** y **Cuenta**, en ese orden (ADR-0162 Enmienda 3); Cuenta es fila simple sin chevron, con blobatar del tamaño de los iconos y dropdown de Perfil, atajo de Tema (claro/oscuro/sistema) y Cerrar Sesión (ADR-0162 Enmienda 6). Los módulos se filtran por su `permission` del registro (`MODULE_REGISTRY`).

> Los roles tipográficos del chrome del shell (topbar, riel, panel de módulo, panel lateral) están normados en [typography-scale.md § Escala del chrome del shell](./typography-scale.md#escala-del-chrome-del-shell-adr-0079).

La **barra de trabajo** (ancho completo, no se desplaza al abrir sheets; ADR-0101 sustituye a la antigua topbar) muestra el título de la vista como **único `<h1>`** de la página (la `description` es su tooltip), `breadcrumbs`, `status`, `titleActions` y `children`. POS vive en el pie del panel (ADR-0162 Enmienda 3); la Calculadora se abre como modal `2xl` desde las herramientas de la barra. Todas las pestañas llevan `rounded-tr-md` y una solapa de ~15° (recorte de 10 px sobre `h-9`) cuyo vértice superior de encuentro se suaviza con un radio visual aproximado de 4 px; el hueco trasero es el fondo de la barra (`bg-sidebar-surface`). Las pestañas se separan levemente (`gap-0.5`). Las inactivas no tienen caja: separador vertical entre sí y `bg-background` en hover; la activa usa `bg-card` con línea superior `primary` (ADR-0233). El grupo de herramientas usa separación compacta (`gap-0.5`); la barra reserva espacio al borde derecho (`pr-6`) para que no quede pegado, y Calculadora/Bandeja mantienen un poco más de ancho y padding horizontal. No hay tope de pestañas: las de documento conservan `min-w-28`, la fila se desplaza y un menú las lista (ADR-0233). Las vistas **no** renderizan título ni descripción propios; `PageSectionHeader` solo dibuja pestañas internas.

Una vista puede montar su propio `<PageHeader>` (p. ej. para `titleActions`) **sin** `navigation`: el sidebar conserva la navegación del módulo (`HeaderProvider.moduleNavigation`).

**Configuración del módulo.** El `[Module]Header` publica `settings={{ label: "Configuración de <Módulo>", open }}` (memoizado con `useMemo`) en su `PageHeader`; las herramientas de la barra muestran el ⚙ y llaman `open`. `HeaderProvider.moduleSettings` lo conserva ante `PageHeader` anidados sin `settings` y lo descarta al cambiar de módulo. El modal y su enlace `?modal=settings` siguen montados en el header. No se pone el ⚙ en `titleActions`.

### 2.1.1 Barra de trabajo (ADR-0101)

`WorkspaceTabBar` sustituye a la topbar: es el primer panel del viewport (`h-12` = `--header-height`). Una sola fila de pestañas con el mismo estilo: la de la **página** elegida en el riel (título e ícono del header de la vista; no se cierra; activa cuando no hay otra pestaña activa), las de los **documentos** abiertos con `openEntity`, la **mesa de conciliación** (`openWorkbench`) y las **notas de crédito/débito en emisión** (`openNoteWizard`, ADR-0143; permanecen montadas para conservar lo ingresado). Las de documento se cierran al cambiar de ruta. En los extremos: estado, `titleActions` y `children` de la vista, migas profundas y, en móvil, el botón de navegación (`UserActions` estaba vacío y se eliminó). El contenido de la pestaña activa ocupa siempre todo el área bajo la barra (full, sin redimensionar, sin cierre por clic fuera): la lista queda inoperable hasta volver a la pestaña de la página. La Calculadora de Costos no es pestaña: abre como modal `2xl` desde las herramientas de la barra (ADR-0162 Enmienda 5).

> **ADR-0233:** activa = `bg-card` + línea superior `primary`; inactivas sin caja, con separadores; texto `nombre · código`; las de documento miden `min-w-28` como mínimo y, si no caben, un menú las lista. Bajo `md` la tira es un selector único.

> **ADR-0234:** las fichas con `presentation: 'modal'` (hoy la OT) son la excepción: se abren como modal, sin pestaña y sin cierre por clic fuera; al abrir otro documento desde ellas se ocultan y reaparecen al cerrarlo.

> **ADR-0152:** las filas de una lista abren **una pestaña por registro** (`openEntity`, varias por entidad, títulos repetidos con ` (2)`); la pestaña de lista ya no es «la fila explorada» y `?selected` es solo enlace profundo.

### 2.2 Sub-vistas de módulo en el riel (caso Tesorería / Centro de Bancos)

Todo acceso a una sub-vista DEBE quedar declarado en el árbol de navegación del módulo (definido en `lib/navigation/<módulo>.ts` y reexportado por `features/<módulo>/navigation.ts`, [ADR-0181](../10-architecture/adr/0181-navegacion-y-consultas-de-selectores-en-la-capa-generica.md)), que es la **fuente única** de la que dependen tanto `[Module]Header` como cualquier header de sección (`BankPageHeader`). Reglas:

- **Sin nav aplanada por headers de página**: ningún header de página puede publicar `navigation` recortando o reescribiendo `subTabs`; si lo hace, deja sub-vistas fuera del riel. La construcción del árbol vive en un helper compartido (`buildTreasuryTabs`).
- **Rutas físicas = ítems del riel**: cada sub-vista es una ruta real. Las rutas **agregadas** ("todos los bancos") son segmentos estáticos que preceden al dinámico (`bank-center/<subView>` antes de `bank-center/[bankId]`); no colisionan porque `[bankId]` es numérico.
- **Páginas agregadas sin header propio**: reutilizan el título/navegación que ya publica el `[Module]Header` del layout; no montan `BankPageHeader`.
- **`TabBar` de página solo para sub-tabs intra-vista** (p. ej. Tarjeta: Cargos No Facturados / Cargos Facturados). El resto de la navegación es exclusivamente del riel.

Caso de referencia: `/treasury/bank-center` expone `overview`, `movements`, `checks`, `loans`, `cards/*` y `reconciliation`, tanto agregados como por banco (`/treasury/bank-center/<bankId>/...`).

## 3. El Layout del Módulo (`layout.tsx`)

Debe ser un **Server Component** para asegurar la eficiencia del renderizado y el SEO (ADR-0183).

### Reglas:
- Debe envolver el contenido en `<PageContainer className="flex flex-col">` (única fuente de verdad del margen exterior `p-8 pt-6`: 24 px arriba y 32 px lados/abajo a `--k = 1`, reemplaza al antiguo `LAYOUT_TOKENS.view`).
- Debe inyectar el componente `[Module]Header` en la parte superior (excepto módulos sin barra de módulo propia en el registro, como `profile`).
- Debe envolver `{children}` en `<div className="flex-1 min-h-0 flex flex-col">{children}</div>` para propagar altura acotada y scroll interno a tablas/colecciones sin desbordar el viewport.
- No debe manejar lógica de negocio, solo estructura visual (y `<ModuleGuard>` cuando el módulo declara permiso).
- Sub-layouts internos (p. ej. `finances/partners/layout.tsx`) pueden actuar como pass-through, nunca re-envolver en `<PageContainer>`.

```tsx
export default function ModuleLayout({ children }: { children: React.ReactNode }) {
    return (
        <PageContainer className="flex flex-col">
            <ModuleHeader />
            <div className="flex-1 min-h-0 flex flex-col">
                {children}
            </div>
        </PageContainer>
    )
}
```

## 4. El Redireccionador de Raíz (`page.tsx`)

Para mantener la compatibilidad con enlaces antiguos (Legacy), la página raíz del módulo debe procesar los antiguos `searchParams`.

```tsx
export default async function ModulePage({ searchParams }) {
    const { view, sub } = await searchParams;
    if (view === 'orders') redirect('/module/orders');
    // ... otros mapeos
    redirect('/module/default-view');
}
```

## 5. Contrato de las Vistas Hijas (`[view]/page.tsx`)

Las páginas dentro de los directorios de vista (sub-carpetas) y sus componentes cliente (`*ClientView`, `*Report`, `*Dashboard`) tienen un contrato simplificado (ADR-0183):

1. **Sin Chrome ni `<PageContainer>` Propio**: NO deben renderizar título/descripción (`PageSectionHeader` solo admite pestañas), `Breadcrumbs` ni `<PageContainer>` anidado (ya provistos por el `layout.tsx` del módulo). Un `PageHeader` anidado solo se justifica para publicar `titleActions` / un título dinámico, y nunca debe envolverse en un `<div>` dentro de un contenedor con `gap-*`/`space-y-*` porque `PageHeader` retorna `null` y produciría un salto vertical vacío.
2. **Sin paddings ni márgenes exteriores propios**: las vistas hijas NO añaden `p-*`, `pt-*`, `px-*`, `py-*` ni `mt-*` en su contenedor raíz para separar la vista del borde (el margen exterior pertenece exclusivamente al `<PageContainer>` del módulo). Si usan `<Tabs>` como conmutador de ruta/sección, todo `<TabsContent>` DEBE declarar `mt-0` para anular el `mt-2` por defecto de `components/ui/tabs.tsx`.
3. **Acciones de Toolbar**: Si la vista requiere un botón de creación (ej. "Nuevo Cliente"), debe renderizar el componente `<ToolbarCreateButton />` y, si es necesario, pasarlo como prop `createAction` al componente de feature.
4. **Independencia**: La página es responsable de cargar sus propios datos (o usar Suspense) y manejar sus propios modales mediante `searchParams` (ej. `?modal=new`).

> **Verificación automática:** `frontend/lib/__tests__/page-layout.contract.test.ts` verifica que los layouts de módulo usen `<PageContainer className="flex flex-col">` + wrapper flex y que ninguna vista hija vuelva a anidar `<PageContainer>`.

---

## 6. Beneficios del Patrón
- **URLs Semánticas**: `/sales/dtes/orders` en lugar de `/sales?view=orders`.
- **Persistencia Visual**: El Header no se re-renderiza al navegar entre sub-vistas del mismo módulo.
- **Desacople**: Las vistas se enfocan en los datos y el contenido, no en la navegación global.

---

## 7. Searchable Entity Detail Route

> **Origen:** ADR-0019 (2026-05-08). **Depende de:** F7 — Detail routes para Universal Search.  
> Ver audit: `50-audit/Arquitectura Django/F7-route-matrix.md` _(snapshot de auditoría retirado; ver historial git)_

### 7.1 Convención de ruta

Toda entidad registrada en el `UniversalRegistry` DEBE tener una ruta accesible en:

```
/[module]/[entity-plural]/[id]
```

Donde:
- `[module]` es el segmento en **inglés** del módulo frontend (tabla §7.2).
- `[entity-plural]` es el **plural canónico en inglés** de la entidad (tabla §7.3).
- `[id]` es el segmento dinámico de Next.js App Router (`[id]/page.tsx`).

La página `[id]/page.tsx` es un **Server Component** que:
1. Fetch de la entidad vía API.
2. Valida permiso `view_*` — devuelve 403 si no autorizado.
3. Llama `notFound()` si el id no existe.
4. **Redirige server-side a `<list_url>?selected={id}`** (ADR-0020). La lista abre el modal/drawer de edición existente con ese `?selected`. No renderiza `EntityDetailPage` (componente decommissionado en T-95).

### 7.2 Tabla app → módulo frontend

| Django app | Segmento frontend | Notas |
|------------|------------------|-------|
| `sales` | `/sales` | |
| `purchasing` | `/purchasing` | |
| `billing` | — | **Sin módulo propio (ADR-0089):** sus vistas DTE viven en `/sales/dtes` (emisión) y `/purchasing/dtes` (recepción) |
| `contacts` | `/contacts` | |
| `accounting` | `/accounting` | Excepción: `Budget` vive en `/finances` (decisión UX preexistente) |
| `inventory` | `/inventory` | Excepción: `Subscription` vive en `/purchasing/subscriptions` (módulo Compras) |
| `treasury` | `/treasury` | |
| `hr` | `/hr` | |
| `production` | `/production` | |
| `tax` | `/tax` | Módulo nuevo — carpeta no existía antes de F7 |
| `workflow` | `/workflow` | Módulo nuevo — carpeta no existía antes de F7 |
| `core` (User) | `/settings` | Users viven bajo Settings |
| `core` (Attachment) | `/files` | Módulo nuevo |

### 7.3 Tabla de patrones canónicos — retirada (ADR-0168)

Ya no hay patrón de URL de detalle por entidad (`detail_url_pattern` se eliminó). Un registro se abre con
`?open=label:id` sobre su página de fondo (`listUrl` en `lib/entity-registry.ts`, que coincide con `list_url` del
backend — test T-103). Ver [document-relations.md](./document-relations.md) §4.

### 7.4 Shell `EntityDetailPage` — eliminado (T-95)

> [!CAUTION]
> **`EntityDetailPage` y las 16 páginas `*DetailClient.tsx` fueron eliminadas en T-95 (ADR-0020).** No existe una ruta de detalle standalone. El patrón canónico es el redirect server-side de `[id]/page.tsx` hacia `<list_url>?selected={id}`, que abre sobre la lista el modal/drawer de edición existente.

**Contexto histórico:** [ADR-0019](../10-architecture/adr/0019-entity-detail-route-convention.md) introdujo rutas `[id]` reales con un shell `EntityDetailPage`; [ADR-0020](../10-architecture/adr/0020-modal-on-list-edit-ux.md) lo revirtió al patrón URL-state (`?selected`). Los componentes quedaron huérfanos y se borraron en T-95.

Para implementar hoy:
- **Redirect de la ruta `[id]`:** ver [list-modal-edit-pattern.md §7](./list-modal-edit-pattern.md).
- **Elección de superficie** (modal centrado vs drawer de entidad embebido): ver [ADR-0027](../10-architecture/adr/0027-basedrawer-crud-forms.md).

### 7.7 Cross-references

- Decision tree para forms: [component-decision-tree.md §5](./component-decision-tree.md)
- Marco de drawers de entidad (`EntityDrawer` + riel): [component-entity-drawer.md](./component-entity-drawer.md)
- Playbook para nueva entidad con ruta `[id]`: [add-feature.md §6](../30-playbooks/add-feature.md)
- ADR original (superseded): [ADR-0019](../10-architecture/adr/0019-entity-detail-route-convention.md) — revertido por ADR-0020
- ADR canónico (URL-state redirect): [ADR-0020](../10-architecture/adr/0020-modal-on-list-edit-ux.md)
- **Patrón canónico de edición desde lista / Universal Search:** [list-modal-edit-pattern.md](./list-modal-edit-pattern.md)
- Matriz de gap: `50-audit/Arquitectura Django/F7-route-matrix.md` _(snapshot de auditoría retirado; ver historial git)_


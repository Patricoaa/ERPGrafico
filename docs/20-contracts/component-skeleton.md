---
layer: 20-contracts
doc: component-skeleton
status: active
owner: frontend-team
last_review: 2026-12-12
stability: contract-changes-require-ADR
---

# Skeleton Components

Controla los **estados de carga** de la aplicación. Existen tres estrategias bien delimitadas; elegir la incorrecta introduce layout shifts (CLS) o código difícil de mantener.

---

## Árbol de Decisión

```
¿En qué momento se muestra el skeleton?
│
├─ Ruta nueva, sin datos previos (first load / Suspense boundary)
│   └─ ¿Qué estructura se carga?
│       ├─ Ruta cuyo contenido es una colección       → PageLayoutSkeleton contentType="none" (solo chrome; el cuerpo es de `Collection.View`, ADR-0209)
│       ├─ Página completa (route `loading.tsx`)       → PageLayoutSkeleton
│       ├─ Página con formulario                      → PageLayoutSkeleton contentType="form"
│       ├─ Tabla de datos                             → `DataTable isLoading={true}` (skeleton de filas integrado)
│       ├─ Tarjetas en grilla                         → CardSkeleton variant="grid"|"product"
│       ├─ Selector de contacto en modo card          → CardSkeleton variant="contact-card"
│       └─ Formulario                                 → PageLayoutSkeleton contentType="form"
│
├─ Datos ya visibles, el usuario filtra / pagina / mutates (refetch)
│   └─ SkeletonShell isLoading={isFetching} + datos placeholder tipados
│
├─ Formulario/modal se abre y necesita datos iniciales asíncronos
│   └─ SkeletonShell isLoading={isFetchingInitialData}
│       (layout-as-skeleton, sin CLS — ver Estrategia 4)
│
└─ Componente con Suspense propio (ej. lazy import de modal)
    └─ Component.Skeleton  (propiedad estática co-localizada)
```

---

## Estrategia 1: Wrappers estáticos (first load)

Para cuando el DOM real no existe todavía. El componente dibuja una silueta estática del layout final.

```tsx
// loading.tsx de ruta
import { PageLayoutSkeleton } from "@/components/shared"
export default function Loading() {
    return <PageLayoutSkeleton hasTabs tabsCount={3} hasToolbar contentType="table" />
}
```

### Regla para `loading.tsx` de ruta

- **Una región, un dueño (ADR-0209):** si el contenido de la ruta es una colección (la página renderiza una `*ClientView` con `Collection`), `loading.tsx` dibuja **solo chrome** (`PageLayoutSkeleton hasToolbar contentType="none"`, con `hasTabs` si la página tiene pestañas). El cuerpo de datos lo dibuja `Collection.View`, con la silueta de la vista ya resuelta (`?view=` o preferencia guardada); `loading.tsx` no recibe `searchParams` y no puede acertarla.
- Next aplica el `loading.tsx` del ancestro más cercano: una ruta con colección bajo un módulo cuyo `loading.tsx` declara cuerpo se sombrea con su propia hoja solo de chrome. Un `loading.tsx` de módulo con rutas mixtas no debe declarar cuerpo.
- **Las fronteras ancestras también cuentan.** Un `loading.tsx` envuelve la página y lo que hay debajo, no el `layout.tsx` de su mismo segmento: al navegar entre módulos, mientras llega el layout del módulo destino se ve el `loading.tsx` del dashboard (`app/(dashboard)/loading.tsx`) o del módulo. Por eso esos archivos son solo chrome; si declararan cuerpo mostrarían una silueta que no coincide con la página que llega (medido: tarjetas en cada cambio de módulo).
- Las rutas sin colección (formularios, informes, detalle) conservan su `contentType`.
- Un test guardia (`lib/__tests__/loading-collection-chrome.contract.test.ts`) lo exige; las páginas aún sin migrar figuran en su lista `LEGACY`, que solo puede encogerse.

Las rutas usan `PageLayoutSkeleton` en sus archivos `loading.tsx`. `AppShellSkeleton` (sidebar + topbar completo) está disponible como fallback de último recurso para un `loading.tsx` de raíz absoluta — actualmente no hay ninguno en uso.

- **Sin padding exterior duplicado (ADR-0183):** dentro de un módulo, `loading.tsx` se renderiza dentro del `<PageContainer>` del `layout.tsx`, por lo que `PageLayoutSkeleton` (y cualquier fallback de `<Suspense>` dentro del layout) **no** añade `p-4` exterior ni modifica los márgenes de `PageContainer` (`p-8 pt-6`).
- En rutas raíz fuera de un layout de módulo (`frontend/app/(dashboard)/loading.tsx`), el propio `loading.tsx` envuelve a `PageLayoutSkeleton` en `<PageContainer>` para igualar la geometría de `DashboardPageClient`.

---

## Estrategia 2: SkeletonShell + datos placeholder (refetch)

Para cuando el DOM ya existe y solo estás esperando datos nuevos. Envuelve el componente real y aplica un shimmer CSS — sin desmontar, sin CLS.

### Patrón completo

```tsx
// 1. Constante tipada co-localizada con el componente
const ORDERS_SKELETON_ROWS: SaleOrder[] = Array.from({ length: 8 }, (_, i) => ({
    id: i,
    number: '——',
    customer_name: '————————————',
    total: 0,
    status: 'draft' as const,
    // ... resto del tipo con valores neutros
}))

// 2. Componente usa SkeletonShell en lugar de early return
function OrdersTable({ data, isFetching }: Props) {
    if (!isFetching && !data.length) return <EmptyState />

    return (
        <SkeletonShell isLoading={isFetching} ariaLabel="Actualizando pedidos">
            <DataTable
                columns={columns}
                data={isFetching ? ORDERS_SKELETON_ROWS : data}
            />
        </SkeletonShell>
    )
}
```

### Por qué los datos placeholder son tipados

Si `SaleOrder` agrega un campo obligatorio, TypeScript fuerza actualizar `ORDERS_SKELETON_ROWS`. El esqueleto nunca puede quedarse desincronizado con el tipo de dominio.

### Antipatrón a evitar

```tsx
// MAL — desmonta el componente real y lo reemplaza por una silueta diferente → CLS
if (isFetching) return <div className="space-y-4"><Skeleton className="h-8 w-full" />…</div>
return <DataTable ... />
```

---

## Estrategia 3: Component.Skeleton (Suspense de componente)

Cuando un componente necesita su propio fallback para un `<Suspense>` (ej. modal lazy, panel pesado), define la propiedad estática `.Skeleton` en el mismo archivo.

```tsx
// MyHeavyComponent.tsx
function MyHeavyComponentBase({ data, loading }: Props) { ... }

MyHeavyComponentBase.Skeleton = function MyHeavyComponentSkeleton() {
    return <SkeletonShell isLoading ariaLabel="Cargando datos"><Placeholder /></SkeletonShell>
}

export const MyHeavyComponent = MyHeavyComponentBase
```

```tsx
// En el consumidor
<Suspense fallback={<MyHeavyComponent.Skeleton />}>
    <MyHeavyComponent data={data} />
</Suspense>
```

**Regla (ADR-0209):** el fallback de un `<Suspense>` de un drawer, modal o panel dentro de una `ClientView` nunca pinta cuerpo de tabla o tarjetas (`LoadingFallback`): `EntityPanelTab` renderiza siempre sus hijos, así que un `lazy` suspende al montar y el skeleton aparecería bajo la colección. Usar `fallback={null}` o no montar el `lazy` hasta que `open` sea verdadero. Lo comprueba el mismo test guardia.

**Ventaja:** el skeleton vive en el mismo archivo que el componente. Un cambio estructural al componente lleva al desarrollador exactamente al lugar donde debe actualizar el skeleton.

---

## Estrategia 4: Form/Modal First Load (layout-as-skeleton)

Para formularios en modales, drawers o wizard steps que necesitan datos asíncronos antes de renderizar su UI completa. Envuelve el formulario real con `<SkeletonShell>` — el DOM existe siempre (sin CLS) y el shimmer overlay oculta el contenido hasta que las dependencias cargan.

### Árbol de decisión anexo

```
¿El formulario necesita datos de la API para renderizar su UI inicial?
│
├─ No → Sin SkeletonShell (render directo)
│
└─ Sí → ¿Todas las dependencias vienen de hooks useQuery?
    │
    ├─ Sí → isFetchingInitialData = dep1Loading || dep2Loading || ...
    │
    └─ No (fetch imperativo en useEffect) → isFetchingDeps state
        + try/finally { setIsFetchingDeps(false) }
        + isFetchingInitialData = open && isFetchingDeps
```

### Patrón completo — hooks useQuery

```tsx
// Todas las dependencias vía hooks useQuery con isLoading
const { uoms, isLoading: isUoMsLoading } = useUoMs()
const { accounts, isLoading: isAccountsLoading } = useAccounts()

const isFetchingInitialData = open && (isUoMsLoading || isAccountsLoading)

return (
    <SkeletonShell isLoading={isFetchingInitialData} ariaLabel="Cargando formulario">
        <Form {...form}>
            ...
        </Form>
    </SkeletonShell>
)
```

### Patrón completo — fetch imperativo en useEffect

```tsx
const [employees, setEmployees] = useState<Employee[]>([])
const [isFetchingEmployees, setIsFetchingEmployees] = useState(false)

useEffect(() => {
    if (open) {
        setIsFetchingEmployees(true)
        api.get('/employees/')
            .then(r => setEmployees(r.data))
            .finally(() => setIsFetchingEmployees(false))
    }
}, [open])

const isFetchingInitialData = open && isFetchingEmployees

return (
    <SkeletonShell isLoading={isFetchingInitialData} ariaLabel="Cargando empleados">
        <Form {...form}>
            ...
        </Form>
    </SkeletonShell>
)
```

### Composite de loading

`isFetchingInitialData` debe cubrir **todas** las async deps del formulario, no solo un subconjunto. Si el formulario usa 3 hooks con `isLoading`, los 3 deben estar en el composite:

```tsx
// ✅ Correcto — cubre todas las dependencias
const isFetchingInitialData = open && (
    isUoMsLoading || isAccountsLoading || isServerDateLoading
)

// ❌ Incorrecto — falta isServerDateLoading, el formulario se muestra incompleto
const isFetchingInitialData = open && (isUoMsLoading || isAccountsLoading)
```

### Antipatrón a evitar — Loader2 condicional

```tsx
// ❌ MAL — desmonta el formulario real y muestra un spinner → CLS
if (loading) return <Loader2 className="animate-spin" />
return <Form>...</Form>

// ✅ BIEN — SkeletonShell overlay sobre el formulario real
<SkeletonShell isLoading={loading}>
    <Form>...</Form>
</SkeletonShell>
```

### Refuerzo de accesibilidad

Cuando `isLoading=true`, `SkeletonShell` aplica `aria-busy="true"` + `aria-live="polite"` para que lectores de pantalla anuncien que el contenido se está cargando. No requiere manejo adicional.

---

## Catálogo completo de componentes

Todos los componentes del catálogo se importan **exclusivamente** desde el barrel:
```tsx
import { SkeletonShell, CardSkeleton, PageLayoutSkeleton, LoadingFallback } from "@/components/shared"
```
Nunca importar directamente desde `@/components/ui/skeleton`.

---

### `CardSkeleton`

| prop | type | default | notas |
|------|------|---------|-------|
| `count` | `number` | `3` | Tarjetas a renderizar |
| `variant` | `'grid' \| 'list' \| 'product' \| 'compact' \| 'contact-card'` | `'grid'` | Forma de las tarjetas |
| `gridClassName` | `string` | — | Configuración de columnas del grid |
| `className` | `string` | — | Clase del contenedor |
| `ariaLabel` | `string` | `'Cargando contenido'` | Label para lectores de pantalla |

---

> **Skeleton de tablas:** `TableSkeleton` y `SharedTableSkeleton` **no existen** (fueron eliminados).
> El loading de tablas es **integrado** en `DataTable` via las props `isLoading` + `skeletonRows`:
> `DataTable` sustituye el body por filas shimmer (`SkeletonShell` + `Skeleton` con shapes
> `bar | pill | icon | code` por columna) manteniendo toolbar, headers y paginación visibles (sin CLS).

---

### `SkeletonShell`

| prop | type | default | notas |
|------|------|---------|-------|
| `isLoading` | `boolean` | **obligatorio** | Activa shimmer + `aria-busy` |
| `children` | `ReactNode` | **obligatorio** | El DOM real a "congelar" |
| `className` | `string` | — | Clase del wrapper |
| `ariaLabel` | `string` | `'Cargando…'` | Label anunciado al activarse |

Cuando `isLoading=false` no renderiza ningún wrapper — devuelve `children` directamente (sin nodo extra en el DOM).

---

### Familia `PageLayoutSkeleton`

Wrappers de alto nivel para rutas completas. Usar en `loading.tsx`.

#### `PageLayoutSkeleton`

| prop | type | default | notas |
|------|------|---------|-------|
| `hasTabs` | `boolean` | `false` | Incluye `PageTabsSkeleton` |
| `tabsCount` | `number` | `3` | Cantidad de pestañas |
| `hasToolbar` | `boolean` | `false` | Incluye `ToolbarSkeleton` |
| `contentType` | `'table' \| 'card' \| 'form' \| 'custom' \| 'none'` | `'table'` | Contenido del cuerpo. `'none'` dibuja solo el chrome (pestañas y barra): para rutas cuyo contenido es una colección, cuyo cuerpo lo dibuja `Collection.View` (ADR-0209) |
| `children` | `ReactNode` | — | Reemplaza el body cuando `contentType='custom'` |

#### Sub-componentes (no usar directamente en `loading.tsx`)

- `PageHeaderSkeleton` — barra superior con icono + título
- `PageTabsSkeleton` — barra de pestañas
- `ToolbarSkeleton` — barra de búsqueda + botones de acción
- `AppShellSkeleton` — shell completo (sidebar + topbar + contenido); disponible como fallback de raíz, actualmente sin uso en `loading.tsx`

---

### `LoadingFallback`

Wrapper de conveniencia para `<Suspense fallback={...}>`.

| prop | type | default | notas |
|------|------|---------|-------|
| `variant` | `'table' \| 'card' \| 'list'` | `'table'` | Tipo de skeleton |
| `message` | `string` | `'Cargando…'` | Forwarded como `ariaLabel` |
| `className` | `string` | — | |

---

## Reglas de import

| Contexto | Regla |
|----------|-------|
| `features/**` | Importar desde `@/components/shared` únicamente. Prohibido `@/components/ui/skeleton`. |
| `app/**` | Idem. |
| `components/shared/**` | Puede usar `@/components/ui/skeleton` internamente (es la implementación). |

Esta regla está aplicada por ESLint (`no-restricted-imports` en `eslint.config.mjs`).

---

## Accesibilidad

- Todos los wrappers compuestos (`DataTable` skeleton rows, `CardSkeleton`, `PageLayoutSkeleton`, `AppShellSkeleton`) llevan `role="status"` + `aria-label`.
- Los sub-componentes (`PageTabsSkeleton`, `ToolbarSkeleton`, `PageHeaderSkeleton`) **no** llevan `role="status"` para evitar regiones live anidadas.
- `SkeletonShell` usa `aria-busy="true"` + `aria-live="polite"` cuando activo.
- `prefers-reduced-motion: reduce` desactiva todas las animaciones shimmer (`animation: none; opacity: 0.5`). Definido en `globals.css`.

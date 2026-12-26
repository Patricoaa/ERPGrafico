---
layer: 20-contracts
doc: component-skeleton
status: active
owner: frontend-team
last_review: 2026-12-26
stability: contract-changes-require-ADR
---

# Skeleton Components

Controla los **estados de carga** de la aplicación.

## Regla: una región, una silueta (ADR-0247)

**Solo dibuja silueta quien conoce la forma final:** el componente que muestra los datos. Las capas anteriores son neutras.

| Capa | Qué muestra |
|---|---|
| Sesión (`AuthGuard`, `/`) | Fondo neutro con texto para lectores de pantalla |
| Ruta (`loading.tsx`) y `Suspense` de un layout | `RouteLoading`: vacío, con un indicador discreto tras 200 ms |
| Página | Nada propio. Es estática salvo necesidad real: `?modal=` se lee en el cliente (`useCreatePanelRoute`) |
| Contenido principal | Import normal, no `lazy` ni `dynamic` |
| Datos que deciden qué se dibuja (perfil, mes de cierre) | `RouteLoading label="…"` |
| Datos de una colección | `Collection.View` (ADR-0209), con la vista preferida ya conocida |
| Datos de otro contenido | El componente real dentro de `SkeletonShell`, con datos placeholder |
| Gráfico dentro de una región que carga | Se monta con datos placeholder; `SkeletonShell` le pone el shimmer |

Un fallo en la primera carga muestra el error con reintento, nunca «sin datos». Regiones distintas pueden terminar en momentos distintos, cada una con una sola silueta.

---

## Árbol de Decisión

```
¿En qué momento se muestra el skeleton?
│
├─ Antes de que exista el componente que muestra los datos (sesión, ruta, layout)
│   └─ RouteLoading (neutro)
│
├─ Una ficha se abre por id y faltan su código o su registro
│   └─ RecordLoading (neutro, donde aparecerá el panel)
│
├─ El componente existe y espera sus primeros datos
│   ├─ Colección                                  → `isLoading` de la fuente; lo dibuja `Collection.View`
│   ├─ Informe, panel o formulario                → SkeletonShell + el componente real con datos placeholder
│   └─ Lista de un selector o popover             → CardSkeleton variant="product"|"compact"|"contact-card"
│
├─ Datos ya visibles, el usuario filtra / pagina / mutates (refetch)
│   └─ Los datos siguen a la vista: `isRefetching` de la colección, o `placeholderData` en la query. Sin silueta
│
├─ Formulario/modal se abre y necesita datos iniciales asíncronos
│   └─ SkeletonShell isLoading={isFetchingInitialData}
│       (layout-as-skeleton, sin CLS — ver Estrategia 4)
│
└─ Componente con Suspense propio (ej. lazy import de modal)
    └─ Component.Skeleton  (propiedad estática co-localizada)
```

---

## Estrategia 1: `RouteLoading` (ruta)

```tsx
// loading.tsx de ruta
import { RouteLoading } from "@/components/shared"

export default function Loading() {
    return <RouteLoading />
}
```

- Next aplica el `loading.tsx` del ancestro más cercano, y al cambiar de módulo se ve el del dashboard mientras llega el layout. Todos son neutros, así que ninguno puede contradecir a la página que llega.
- Un segmento nuevo solo necesita el suyo si tiene páginas dinámicas bajo un layout propio. No se crea para rutas que solo redirigen.
- El margen exterior lo pone el `PageContainer` del layout: `RouteLoading` no añade padding.
- Lo comprueba `lib/__tests__/route-loading.contract.test.ts`.

---

## Estrategia 2: SkeletonShell + datos placeholder (primera carga)

Envuelve el componente real, con datos placeholder tipados, y aplica un shimmer CSS: la silueta es su propio layout. En una colección no hace falta: lo hace `Collection.View`.

### Patrón completo

```tsx
// 1. Constante tipada co-localizada con el componente
const SUMMARY_PLACEHOLDER: OrderSummary = { total: 0, pending: 0, by_month: [{ month: "1", total: 1 }] }

// 2. El componente real, con el placeholder mientras llega la primera respuesta
function OrderSummaryPanel() {
    const { data, isLoading, isError, error, refetch } = useOrderSummary()
    if (!data && isError) return <LoadError error={error} onRetry={refetch} />

    return (
        <SkeletonShell isLoading={isLoading} ariaLabel="Cargando resumen de pedidos">
            <OrderSummary data={data ?? SUMMARY_PLACEHOLDER} />
        </SkeletonShell>
    )
}
```

### Por qué los datos placeholder son tipados

Si `OrderSummary` agrega un campo obligatorio, TypeScript fuerza actualizar `SUMMARY_PLACEHOLDER`. El esqueleto nunca puede quedarse desincronizado con el tipo de dominio.

### Antipatrón a evitar

```tsx
// MAL — desmonta el componente real y lo reemplaza por una silueta diferente → CLS
if (isLoading) return <div className="space-y-4"><Skeleton className="h-8 w-full" />…</div>
return <OrderSummary ... />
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

Cuando `isLoading=true`, el contenido de `SkeletonShell` es `inert`: ni el foco ni los lectores de pantalla llegan a controles con datos de relleno. La carga se anuncia con un `role="status"` aparte. No requiere manejo adicional.

### `isLoading` es la primera carga

Al terminar, `SkeletonShell` vuelve a montar a sus hijos: así un formulario parte de los datos reales. Por eso `isLoading` no debe volver a ser verdadero mientras la persona trabaja: perdería el foco y el estado local. Una dependencia que se pide a mitad de edición (las variantes del producto recién elegido) la espera su propio campo, deshabilitado.

---

## Catálogo completo de componentes

Todos los componentes del catálogo se importan **exclusivamente** desde el barrel:
```tsx
import { SkeletonShell, CardSkeleton, RouteLoading, RecordLoading } from "@/components/shared"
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
| `isLoading` | `boolean` | **obligatorio** | Primera carga. Activa shimmer, `inert` y `aria-busy` |
| `children` | `ReactNode` | **obligatorio** | El componente real con datos placeholder. Sin forma conocida, usa `RouteLoading` o `RecordLoading` (ADR-0247) |
| `className` | `string` | — | Clase del wrapper |
| `ariaLabel` | `string` | `'Cargando…'` | Label anunciado al activarse |

Cuando `isLoading=false` no renderiza ningún wrapper — devuelve `children` directamente (sin nodo extra en el DOM). Eso implica un remontaje al terminar la carga (ver Estrategia 4).

---

### `RouteLoading`

| prop | type | default | notas |
|------|------|---------|-------|
| `label` | `string` | `'Cargando página'` | Texto para lectores de pantalla |

Lleva `role="status"`. El indicador visible aparece tras 200 ms y no gira con `prefers-reduced-motion`.

> La familia `PageLayoutSkeleton` (`AppShellSkeleton`, `PageHeaderSkeleton`, `PageTabsSkeleton`, `ToolbarSkeleton`) **no existe**: se retiró con ADR-0247.

---

### Contenido que espera sus datos

`{datos && <Panel />}` como hijo de `SkeletonShell` lo deja sin forma y pinta un bloque genérico. Un control lo impide
(`lib/__tests__/skeleton-shell-children.contract.test.ts`). Dos salidas:

- **La forma se conoce** (ajustes, pestañas de caja): `<Panel datos={datos ?? PLACEHOLDER} />`.
- **La forma depende del registro** (cuadre fiscal, recepción, perfil): `RouteLoading` y, con los datos, el panel.

`DrawerFrame` y `EntityDrawer` hacen lo segundo mientras llega el registro, salvo que se les pase `loadingContent`.

### `RecordLoading`

| prop | type | default | notas |
|------|------|---------|-------|
| `label` | `string` | **obligatorio** | Qué se carga, sin «Cargando»: «liquidación», «presupuesto» |

Espera de una ficha que se abre por id (código diferido o registro). Usa `RouteLoading` en el sitio donde aparecerá el panel: las fichas se montan en la raíz de la app y en el flujo quedaría fuera de la vista. Dentro de un panel en línea (POS) ocupa su sitio.

> `LoadingFallback` **no existe**: se retiró con ADR-0247. Usa `RouteLoading`.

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

- Todos los wrappers compuestos (`DataTable` skeleton rows, `CardSkeleton`, `RouteLoading`) llevan `role="status"` + `aria-label`.
- `SkeletonShell` usa `inert` + `aria-busy="true"` cuando activo, y anuncia `ariaLabel` con un `role="status"` fuera del contenido inerte.
- `prefers-reduced-motion: reduce` desactiva todas las animaciones shimmer (`animation: none; opacity: 0.5`). Definido en `globals.css`.

---
layer: 20-contracts
doc: component-state-sync
status: active
owner: frontend-team
last_review: 2026-06-22
stability: contract-changes-require-ADR
preconditions:
  - component-form-patterns.md
  - autosave-contract.md
adr:
  - 0051-adjust-state-during-render
  - 0098-form-reset-layout-effect
---

# State Synchronization — Adjust State During Render

> **Documentos relacionados:**
> - [ADR-0051](../10-architecture/adr/0051-adjust-state-during-render.md) — decisión arquitectural (estado local)
> - [ADR-0098](../10-architecture/adr/0098-form-reset-layout-effect.md) — inicialización de formularios en layout effect
> - [component-form-patterns.md](./component-form-patterns.md) — formularios, surfaces, initialization
> - [autosave-contract.md](./autosave-contract.md) — autosave + `form.reset()` interaction
> - [hook-contracts.md](./hook-contracts.md) — `useInitializeForm` canonizado

---

## 1. El Problema: Cascading Renders

### Por qué `useEffect` + `setState` es problemático

```tsx
// ❌ ANTIPATRÓN — setState sincrónico en effect body
useEffect(() => {
    if (settings && !initialized) {
        form.reset(settings)
        setInitialized(true)    // ← setState sincrónico
    }
}, [settings, form, initialized])
```

Flujo resultante:

```
render → useEffect → setInitialized(true) → re-render
                                              → useEffect corre de nuevo
                                              → (guard !initialized lo detiene)
                                              → 1 re-render extra INNECESARIO
```

React no puede batchear `setState` llamado en el body de un `useEffect` con el render que lo originó. Siempre causa al menos 1 render adicional.

### Por qué el React Compiler lo marca como error

React Compiler (eslint) no puede probar estáticamente que el guard `if (!initialized)` previene un loop infinito. Si `settings` cambia en cada refetch de TanStack Query (nueva referencia), el effect se ejecuta cada vez. El compiler exige que **todo `setState` esté fuera del body de un effect** o envuelto en un event handler / timeout / promesa.

---

## 2. El Patrón Canónico: "Adjust State During Render"

### Mecánica

```tsx
// ✅ PATRÓN CANÓNICO — setState durante render
const [prevValue, setPrevValue] = useState(initialValue)

if (incomingValue !== prevValue) {
    setPrevValue(incomingValue)
    setLocalState(incomingValue)   // ← ajuste sincrónico, permitido
}
```

**Por qué funciona**: Los `setState` llamados durante la fase de render son batcheados por React dentro del mismo render. No hay ciclo render→effect→render. React simplemente continúa renderizando con el estado actualizado.

**Regla de oro**: Si puedes expresar la sincronización como `if (prop !== state) setState(prop)` **sobre estado local del mismo componente**, hazlo durante render, no en un effect. No apliques esta regla a stores externos consumidos por componentes hijos (react-hook-form) — ver ADR-0098.

### Cuándo usar

| Señal | Usar adjust-during-render | Usar effect |
|-------|--------------------------|-------------|
| Sincronizar props → estado local | ✅ | ❌ |
| Sincronizar URL params → estado local | ✅ | ❌ |
| Inicializar form desde datos del servidor | ❌ | ✅ `useInitializeForm` / `useInitializeDrawerForm` (layout effect — ADR-0098) |
| Fetch de datos | ❌ | ✅ `useEffect` |
| Subscriptions / WebSocket | ❌ | ✅ `useEffect` |
| Analytics / logging | ❌ | ✅ `useEffect` |
| Timers / intervals | ❌ | ✅ `useEffect` |
| DOM manual (focus, scroll) | ❌ | ✅ `useEffect` / `useLayoutEffect` |

### Diagrama de decisión

```mermaid
graph TD
    START["Necesito sincronizar<br/>estado"] --> Q1{"¿Es un side-effect<br/>con imperatividad<br/>(fetch, timer, DOM)?"}
    Q1 -->|Sí| EFFECT["useEffect — mantener"]
    Q1 -->|No| Q2{"¿La fuente y el destino<br/>son del mismo tipo<br/>(string→string, number→number)?"}
    Q2 -->|Sí| ADJUST["Adjust state during render<br/><code>if (src !== state) setState(src)</code>"]
    Q2 -->|No| Q3{"¿Es form.reset()<br/>desde datos de API?"}
    Q3 -->|Sí| INIT_HOOK["useInitializeForm() /<br/>useInitializeDrawerForm()<br/>layout effect — ADR-0098"]
    Q3 -->|No| ADJUST_MAP["Adjust with mapping<br/><code>if (src !== prev) { prev = src; setState(mapper(src)) }</code>"]
```

---

## 3. Variante 1: Props → State (render-aware sync)

### Cuándo

Un componente recibe una prop y necesita mantener un estado local derivado que se actualiza cuando la prop cambia, pero que el usuario puede modificar localmente (ej: valor de input controlado, estado de UI efímero, o estado que debe resetearse al abrir/cerrar).

### Patrón existente en el proyecto

**WorkOrderWizard** (`frontend/features/production/components/WorkOrderWizard.tsx`):

```tsx
const [prevMode, setPrevMode] = useState(mode)
const [prevOpen, setPrevOpen] = useState(open)

if (mode !== prevMode || open !== prevOpen) {
    setPrevMode(mode)
    setPrevOpen(open)
    setLocalOrderId(open && mode.kind === 'manage' ? mode.orderId : null)
    if (open) { /* reset creation flow state */ }
}
```

**ActionConfirmModal** (`frontend/components/shared/ActionConfirmModal.tsx`):

```tsx
const [prevOpen, setPrevOpen] = useState(open)
if (open !== prevOpen) {
    setPrevOpen(open)
    if (open) setReason("")
}
```

### Template canónico

```tsx
interface Props {
    open: boolean
    itemId: number | null
}

function MyComponent({ open, itemId }: Props) {
    const [prevOpen, setPrevOpen] = useState(open)
    const [localId, setLocalId] = useState<number | null>(null)

    // Adjust state during render — sincronización libre de cascada
    if (open !== prevOpen) {
        setPrevOpen(open)
        if (open) {
            setLocalId(itemId)
            // resetear cualquier otro estado efímero
        } else {
            setLocalId(null)
        }
    }

    // Resto del componente...
}
```

---

## 4. Variante 2: Server Data → Form (`useInitializeForm`)

### Cuándo

Un panel de configuración (settings) carga datos vía TanStack Query y debe inicializar un `react-hook-form`. Es el escenario más común en el proyecto (≥10 ocurrencias en `UnifiedAccountsView.tsx`).

### Hook canónico

Ver [hook-contracts.md §useInitializeForm](./hook-contracts.md#useinitializeformtdata-tform-).

```tsx
useInitializeForm({
    form,
    data: settings,
    mapData: (s) => ({
        default_revenue_account: s.default_revenue_account?.toString() ?? null,
        default_service_revenue_account: s.default_service_revenue_account?.toString() ?? null,
    }),
})
```

El hook aplica `form.reset()` dentro de un layout effect (`useIsomorphicLayoutEffect`), no durante el render. Esto es obligatorio desde React 19: `react-hook-form` notifica a los `Controller` montados, y hacerlo durante el render de otro componente dispara el warning de cross-component update (ADR-0098).

### ¿Qué reemplaza?

```diff
- const [initialized, setInitialized] = useState(false)
- useEffect(() => {
-     if (settings && !initialized) {
-         form.reset({ /* mapped */ })
-         setInitialized(true)
-     }
- }, [settings, form, initialized])
+ useInitializeForm({ form, data: settings, mapData })
```

### Interacción con `useAutoSaveForm`

`useInitializeForm` llama `form.reset()` dentro de un **layout effect**, no durante el render. El reset emite eventos de `form.watch()` sin `info.name`, que la suscripción de `useAutoSaveForm` ya ignora, por lo que no se programan saves fantasma. El `isResettingRef` de `useAutoSaveForm` sigue protegiendo el reset interno posterior a un save exitoso.

---

## 5. Variante 3: URL → State (Derivación Directa)

### Cuándo

Un estado local es un reflejo directo de un query param de la URL. No hay transformación ni lógica intermedia.

### Regla

Si el estado se puede **derivar** del query param, no existe como `useState`. Se lee directamente de `searchParams`.

```tsx
// ✅ DERIVACIÓN DIRECTA
const searchParams = useSearchParams()
const router = useRouter()
const pathname = usePathname()

const selectedId = searchParams.get('selected')         // string | null
const isNewModalOpen = searchParams.get("modal") === "new"  // boolean

// ❌ NO HACER — useState + useEffect para derivar de URL
const [isOpen, setIsOpen] = useState(searchParams.get("modal") === "new")
useEffect(() => { setIsOpen(searchParams.get("modal") === "new") }, [searchParams])
```

#### Excepción: estado transicional

Cuando se necesita un estado que persiste más allá del query param (ej: "hub se abrió alguna vez aunque ahora esté cerrado"), se puede usar un ref:

```tsx
// ✅ ESTADO TRANSICIONAL — ref que NO causa re-render
const hubEverOpenedRef = useRef(false)
if (isHubOpen && selectedId) hubEverOpenedRef.current = true
if (hubEverOpenedRef.current && !isHubOpen && selectedId) {
    // limpiar URL — mover a callback, no a effect
    onHubClose?.()
}
```

### Hooks canónicos existentes

| Hook | Propósito | Documentación |
|------|-----------|---------------|
| `GlobalModalProvider` (`DocumentLinkReader`) | `?open=label:id[&view=]` → pestaña del registro (ADR-0168) | `component-entity-drawers.md` §2.2.1 |
| `useViewMode` | `?view=<mode>` → persist + URL | `component-datatable-views.md` |

---

## 6. Variante 4: Drawer Form Reset (Layout Effect)

### Cuándo

Un Drawer CRUD recibe `initialData` (objeto) o vacío y necesita limpiar/rellenar su `react-hook-form` cada vez que se abre o cambia la entidad. No usar `useEffect` con `form.reset` (corre después del paint y produce flash) ni resetear durante el render (React 19 avisa porque los `Controller` montados se actualizan desde otro componente).

### Patrón canónico

Usar [`useInitializeDrawerForm`](../../frontend/hooks/useInitializeDrawerForm.ts). Internamente mantiene una "clave de reset" (`open` + id) y ejecuta `form.reset()` en un `useIsomorphicLayoutEffect`, una sola vez por clave:

```tsx
useInitializeDrawerForm({
    form,
    open,
    initialData: bomToEdit,
    defaultValues: () => defaultFormValues,
    mapData: mapEntityToForm,
})
```

**Beneficios:**
- Un solo hook y una sola clave de reset (frente a `wasOpen` + `lastResetId`).
- Inicialización antes del paint: sin flashes ni `requestAnimationFrame`.
- Sin warnings de React 19 por cross-component update ([ADR-0098](../10-architecture/adr/0098-form-reset-layout-effect.md)).
- Funciona tanto con `initialData` sincrónica como asincrónica (fetch posterior a la apertura).

---

## 7. Migración: Cómo Refactorizar los Escenarios

### Escenario A: Form initialization (10 ocurrencias)

**Antes:**
```tsx
const [initialized, setInitialized] = useState(false)

useEffect(() => {
    if (settings && !initialized) {
        form.reset({ /* mapped values */ })
        setInitialized(true)
    }
}, [settings, form, initialized])
```

**Después:**
```tsx
useInitializeForm({
    form,
    data: settings,
    mapData: (s) => ({
        default_revenue_account: s.default_revenue_account?.toString() ?? null,
    }),
})
```

### Escenario B: URL param → local state (6 ocurrencias)

**Antes:**
```tsx
const [hubEverOpened, setHubEverOpened] = useState(false)

useEffect(() => {
    if (isHubOpen && selectedId) setHubEverOpened(true)
}, [isHubOpen, selectedId])
```

**Después:**
```tsx
// Derivar directamente — estado transicional con ref si necesario
const hubEverOpened = isHubOpen && !!selectedId

// Si necesita limpiar URL al cerrar, mover a callback onClose del hub
```

### Escenario C: Props → local state (2 ocurrencias)

**Antes:**
```tsx
const [dialogOpen, setDialogOpen] = useState(isNewModalOpen)

useEffect(() => {
    setDialogOpen(isNewModalOpen)
}, [isNewModalOpen])
```

**Después:**
```tsx
// Si no hay diferencia entre prop y state, derivar directamente
const dialogOpen = isNewModalOpen

// Si necesita estado "sucia" (el usuario puede cerrar pero queremos tracking),
// usar adjust-during-render con ref
```

---

## 8. Forbidden Patterns

- ❌ **`useEffect { setState(...) }`** para sincronizar props/URL → estado local. Usar adjust-during-render o derivación directa.
- ❌ **`useEffect { form.reset(...) }`** para inicializar formularios (corre después del paint → flash). Usar `useInitializeForm` / `useInitializeDrawerForm` (layout effect).
- ❌ **`form.reset(...)` durante el render** con `Controller`s montados. React 19 lo reporta como cross-component update. Usar los hooks canónicos (ADR-0098).
- ❌ **`useState + useEffect` para derivar de `searchParams`**. Leer `searchParams` directamente.
- ❌ **`useEffect { setFlag(true) }`** como guard de inicialización. Usar ref o eliminar el flag si es derivable.

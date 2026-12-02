---
layer: 20-contracts
doc: component-entity-drawers
status: active
owner: frontend-team
last_review: 2026-11-30
stability: contract-changes-require-ADR
preconditions:
  - component-drawer.md
  - entity-identity.md
  - list-modal-edit-pattern.md
related_adrs:
  - ADR-0028 (entity-drawer registry — this contract)
  - ADR-0027 (BaseDrawer for CRUD forms)
  - ADR-0020 (URL-state edit pattern)
---

> **Actualización (ADR-0170, fase 8):** `FormSplitLayout`, `useDrawerMode` y `Drawer.mode` se retiraron. Las fichas de entidad usan `EntityDrawer` (`component-entity-drawer.md`); los formularios de operación y las fichas documentales usan `DrawerLayout` (`rightRail`, `rightRailCollapsible`, `rightRailStorageKey`, `contentClassName`) y derivan el modo con `modeProp ?? (registro ? "edit" : "create")`. Donde este documento nombre las piezas retiradas, léelo con esa sustitución; el contrato nuevo prevalece.

# Contract: Entity Drawer Registry & Global Opener

> **Origen:** [ADR-0028](../10-architecture/adr/0028-entity-drawer-registry.md). Reemplaza a `TransactionViewModal`.

Define cómo abrir el drawer de cualquier entidad **desde cualquier componente** (badges, links de
documento origen, acciones de fila) sin tocar la URL ni reimplementar modales locales. Tres piezas:

1. **`DrawerMode`** — los 3 modos de un drawer de entidad (`create | edit | view`).
2. **`ENTITY_DRAWERS`** — registro `label → drawer`, con opener imperativo `openEntity`.
3. **`DocumentRefLink`** + **`useNavigator`** — enlace y apertura de otro documento (ADR-0168).

---

## 1. `DrawerMode` — modo dual/triple

**Archivo:** `frontend/features/_shared/drawer/types.ts`

```ts
export type DrawerMode = 'create' | 'edit' | 'view'

export interface DrawerBaseProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode?: DrawerMode
  onSuccess?: () => void
}
```

| Modo | Cuándo | Comportamiento | Ruta de apertura |
|------|--------|----------------|-----------------|
| `create` | sin `initialData`/`id` | formulario vacío, footer "Crear {Entidad}" | `openEntity` o montaje directo |
| `edit` | con `initialData`/`id` | pre-fill, dirty tracking, footer "Guardar Cambios" | vía `openEntity(label, id, fila)` desde la lista (ADR-0152); `?selected={id}` solo como enlace profundo |
| `view` | lectura | campos read-only, sin footer de edición; reemplaza al difunto `TransactionViewModal` | `openEntity` (del registro) |

> **ADR-0152:** las filas de una lista abren su registro con `openEntity(label, id, fila)` y el adaptador de `ENTITY_DRAWERS` (a menudo `RecordDrawer`, que usa la fila o carga por id) monta el drawer en **modo edición**; varias pestañas por entidad. Los puntos siguientes sobre `view`/`edit` describen el estado previo a ADR-0152 y se leen con esta excepción.
>
> **Importante (previo):** `ENTITY_DRAWERS` y `openEntity` solo abren drawers en modo `view` (o `create` si no hay `id`). El modo `edit` **jamás** se alcanza desde el registro — es exclusivo del patrón `?selected` que monta el drawer directamente con `initialData` de la lista. No pasar `mode="edit"` en adaptadores de `ENTITY_DRAWERS`.

- Un drawer **deriva** el modo con el hook canónico: `const { mode, isView } = useDrawerMode({ mode: modeProp, initialData })`. **Jamás resolver el modo inline**.
- Un drawer de entidad es un componente con sufijo `Drawer` (ver [naming-conventions.md](../90-governance/naming-conventions.md)) que monta su propia `<Drawer>` ([component-drawer.md](./component-drawer.md)).

---

## 2. Registro `ENTITY_DRAWERS` + opener imperativo

### 2.1 El registro

**Archivo:** `frontend/lib/entity-drawers.tsx`

```ts
/** Props que el opener global pasa a TODO drawer de entidad. */
export interface EntityDrawerProps {
  id: number
  open: boolean
  onOpenChange: (open: boolean) => void
  data?: unknown            // datos pre-fetcheados opcionales — evita el round-trip
  onSuccess?: () => void
  segmenter?: React.ReactNode  // segmentador opcional renderizado al pie del drawer
}

export const ENTITY_DRAWERS: Record<string, (props: EntityDrawerProps) => ReactNode>
export function hasEntityDrawer(label: string | undefined | null): boolean
```

Cada entrada es un **adaptador** que: (a) carga el componente con `next/dynamic` (code-splitting +
skeleton), y (b) mapea las props genéricas a la forma específica del drawer.

```tsx
// frontend/lib/entity-drawers.tsx
const SaleOrderDrawer = dynamic(() => import("@/features/sales").then(m => m.SaleOrderDrawer), {
  ssr: false, loading: () => skeleton("orden de venta"),
})

export const ENTITY_DRAWERS = {
  "sales.saleorder": ({ id, open, onOpenChange }) => (
    <SaleOrderDrawer id={id} open={open} onOpenChange={onOpenChange} />
  ),
  "contacts.contact": ({ id, data, open, onOpenChange, onSuccess }) => (
    <ContactDrawer contact={data ?? { id }} open={open} onOpenChange={onOpenChange} onSuccess={onSuccess} />
  ),
  // … 37 entidades registradas
}
```

> El `label` es la clave Django `app.model` — la **misma** que usa `ENTITY_REGISTRY`
> ([entity-identity.md](./entity-identity.md)). Mantenelas alineadas.

> **Prop canónico `id`:** los transaction drawers extienden `TransactionDrawerProps` (`id: number | null` requerido) y resuelven `id ?? <specificId>` internamente. En el adaptador pasá **`id={id}`** — no el alias específico (`orderId`/`invoiceId`/…), que solo existe por compatibilidad y deja el `id` requerido sin setear. El adaptador de `ENTITY_DRAWERS` DEBE usar `id`, `initialData` (o `data`) y `onSuccess` estandarizados. Nunca mapear a eventos custom como `onSaved` o `onUpdate`.

> **Una sola estrategia de datos:** Un drawer elige UNA estrategia de datos. O recibe `initialData` (objeto completo provisto por la lista) y NO hace fetch interno, o recibe un `id` y hace su propio fetch. JAMÁS mezclar `initialData` y fetch interno (evita doble fuente de verdad).

### 2.2 Opener — `GlobalModalProvider`

**Archivo:** `frontend/components/providers/GlobalModalProvider.tsx` (montado una sola vez en el layout autenticado)

```ts
const { openEntity, closeEntity, hasEntityDrawer } = useGlobalModals()

openEntity('sales.saledelivery', 123)                    // abre el drawer registrado (modo derivado)
openEntity('contacts.contact', 7, contactObj)            // con datos pre-fetcheados
openEntity('inventory.stockmove', 9, undefined, undefined, { display: 'MOV-9' })
closeEntity()   // cierra todas las pestañas
goBackEntity()  // vuelve al documento anterior
```

| API | Tipo | Notas |
|-----|------|-------|
| `openEntity` | `(label, id, data?, segmenter?, options?: { display?: string }) => void` | Advierte en consola (no rompe) si no hay drawer registrado. `options.display` es el texto que verá el "Volver a …" del documento que se abra encima |
| `closeEntity` | `() => void` | Cierra **todas** las pestañas (documentos y herramientas) |
| `activateTab` / `closeTab` | `(key: string) => void` | Activan/cierran una pestaña, con guarda de cambios sin guardar |

**Pestañas efímeras (ADR-0101, sustituye la pila y las migas de ADR-0080/0100).** `openEntity` abre el documento como **pestaña** en la barra de trabajo permanente (`WorkspaceTabBar`, bajo la topbar) o activa la pestaña si ya está abierta (sin tope: se comprimen y la fila se desplaza horizontalmente, ADR-0101 Enmienda 3). Solo se monta el drawer de la pestaña activa; el provider no envuelve nada: los drawers no necesitan cambios. Cerrar (X / Escape / × de la pestaña / `onSuccess`) cierra la pestaña activa y activa a su vecina, con guarda. Las pestañas se cierran al cambiar de página y no se serializan en la URL. `closeEntity` cierra todas. La Calculadora de Costos ya no es pestaña: abre como modal `2xl` desde las herramientas de la barra, al igual que el buscador y la bandeja `md` (ADR-0162 Enmienda 5). ~~`?selected` es una sola pestaña, la fila explorada: elegir otra la reemplaza~~ — **superseded por ADR-0152**: cada registro abre su propia pestaña (varias por entidad; títulos repetidos se desambiguan ` (2)`); el único enlace profundo es `?open=label:id` (ADR-0168, lo lee `GlobalModalProvider`).

**Drawers que monta la página (solo creación `?modal=new` y paneles de acción con `variant`; ADR-0152).** Los registros ya no se montan aquí: se registran en `ENTITY_DRAWERS` y se abren con `openEntity`; un test de contrato (`entity-panel-registry.contract.test.ts`) exige que todo `EntityPanelTab` sin `variant` use una etiqueta registrada. Dos piezas, siempre juntas:

```tsx
const panel = useCreatePanelRoute<Contact>({ endpoint: '/contacts', external: { open: externalOpen, onOpenChange } })
<EntityPanelTab label="contacts.contact" {...panel.tab}>
  {(open) => <ContactDrawer open={open} contact={panel.entity ?? undefined} onOpenChange={(o) => { if (!o) panel.close() }} />}
</EntityPanelTab>
```

- `useCreatePanelRoute` (`@/hooks`) es el lugar canónico para el panel de **creación** de una página (`?modal=new` o `external`, con `actions: []`) y su cierre con guarda. Abrir un registro es `openEntity`; una acción sobre un registro (ejecución de presupuesto, desembolso, edición en panel de página) es estado de la página (`useState`) que alimenta `EntityPanelTab` (ADR-0168). Las vistas pueden usar `router.replace` solo para sus propios filtros.
- Varios paneles sobre una ruta se separan con `actions` (`[null, 'detail']`, `['disburse']`, `['view']`); `create: false` en los paneles que no crean; `enabled` / `resolved` cubren pestañas de la página y selecciones que la vista resuelve de sus filas.
- `EntityPanelTab` (`@/components/providers`) registra la pestaña mientras `open`, muestra el drawer solo con su pestaña activa y a tamaño completo, y llama `onClose` al cerrar la pestaña. `id = null` = creación. Para estado no ligado a la URL (p. ej. libro de crédito) se pasan `id`/`open`/`onClose` a mano.
- Alcance: **todo lo que crea o edita una entidad** es pestaña (drawers, wizards y modales de formulario). Quedan como overlay las acciones puntuales sobre un registro (pagar, depositar, cerrar sesión/año/periodo, confirmaciones, historiales y detalles de solo lectura).
- Parámetro propio: `createValue` (`modal=new-device`, `modal=batch`). Dos paneles del mismo registro se distinguen con `variant` en `EntityPanelTab`.
- Un `BaseModal` (y por tanto un `GenericWizard` en `surface="modal"`) montado dentro de `EntityPanelTab` se renderiza solo como panel a tamaño completo (`PersistentPanelContext`); no hay que reescribirlo como `Drawer`.

**Ficha documental (ADR-0083, revierte D4).** Los documentos abren su ficha documental ([component-document-sheet.md](./component-document-sheet.md)): OV y OC → `OrderSheet`, factura/nota → `InvoiceSheet` (U2–U3; `SaleOrderDrawer`, `PurchaseOrderDrawer` e `InvoiceDrawer` eliminados). Ningún label redirige al Order Hub. Las fichas documentales **no** reciben `onSuccess` en su adaptador: sus acciones no deben cerrar la pila.

**`LazyDrawer` (legacy, GAP-12).** `DRAWER_MAP` se retiró: `LazyDrawer({ type, id, open, onOpenChange })` traduce el `docType` snake_case (`TYPE_TO_REGISTRY` + `service_obligation`, `inventory_document`) al label y renderiza el adaptador de `ENTITY_DRAWERS`. Hay un solo registro de fichas. Para código nuevo usar `openEntity`.

**Asientos por id.** `openEntity('accounting.journalentry', id)` sin `data` abre el asiento en **modo vista** cargado por id (antes abría el formulario de creación). Sin `data` ni `id` → creación.
| `useGlobalModals()` | hook | Acciones + estado de stacking de sheets (offsets de `CollapsibleSheet`) |
| `useGlobalModalActions()` | hook | Solo acciones (sin re-render por estado de sheets) |

> **Histórico:** los openers `openWorkOrder(id)`, `openContact(id, data?)` y `openTreasuryAccount(id)` fueron **eliminados** — todo pasa por `openEntity(label, id, data?)`. No reintroducirlos.

### 2.2.1 Enlace profundo `?open` y `useNavigator` (ADR-0168)

- **Único enlace profundo:** `{fondo}?open={label}:{id}[&view={vista}]`. Lo lee **solo** `GlobalModalProvider` (`DocumentLinkReader`, bajo `Suspense`), después del reinicio de pestañas por cambio de ruta: abre la pestaña una vez y limpia `open`/`view` con `router.replace`. Funciona en cualquier página; la de fondo es contexto. Un valor que no se puede usar (formato inválido o tipo sin ficha) muestra un aviso y no abre nada.
- **`view`** llega a la ficha como `EntityDrawerProps.view` (`OpenEntityOptions.view`); la ficha que no lo reconoce lo ignora. Las acciones que ejecutan algo no viajan en el enlace.
- **`useNavigator()`** (`@/hooks/useNavigator`) es el único punto de apertura de «otro documento»: `open(ref)` (pestaña sobre la página actual; sin ficha → `go`), `go(ref, { replace? })` (`router.push` al fondo con `?open`, siempre por `runGuarded`) y `hrefFor(ref)` (el mismo enlace, para `<a href>`). Las funciones puras viven en `lib/document-navigation.ts` (`parseOpenParam`, `documentHref`, `documentHomeUrl`); el fondo de un tipo es su `listUrl` en `ENTITY_REGISTRY`.
- `openEntity` directo queda para registros **de la propia página** (fila de su colección, «nuevo»).
- **Migración completa en las listas (ADR-0168, PR 2–5):** `useDeepLinkEntity`, `useEntityRouteActions`, `useDocumentSheetRoute` y `useSelectedEntity` se eliminaron (PR 6: `useCreatePanelRoute` solo crea; la fila activa la da `useActiveEntityId`); ninguna vista lee `?selected` / `?action` (queda solo la bandeja de tareas, que sale con las notificaciones en PR 7). Las acciones —desembolsar, depositar, pagar, editar cargo o asiento, ejecución de presupuesto, preview de cierre, ficha de grupo del cuadre— son estado de la página.

### 2.3 `segmenter` — segmentador de datos opcional

El prop `segmenter` permite inyectar un **segmentador de datos** (filtros de rango, categoría, etc.)
al pie del drawer, útil cuando el drawer contiene visualizaciones (gráficos, tablas resumen).

**Flujo de datos:**

```
EntityBadge segmenter={...}
  → openEntity(label, id, data, segmenter)
    → GlobalModalProvider.renderEntityDrawer()
      → EntityDrawerProps.segmenter
        → DrawerComponent (lo renderiza al fondo si existe)
```

- `EntityBadge` acepta `segmenter?: React.ReactNode` y lo pasa a `openEntity`.
- `EntityDrawerProps` incluye `segmenter?: React.ReactNode`.
- Cada drawer **decide** si renderiza el segmenter (típicamente envuelto en `<div className="border-t pt-4 mt-4">{segmenter}</div>` al final de su contenido).
- Es **totalmente opcional por entidad** — si no se pasa, el drawer no renderiza nada extra.

### 2.4 Cómo registrar una entidad nueva

1. Construir el drawer de entidad (`<EntityName>Drawer`) con `mode?: DrawerMode` (§1).
2. Exportarlo desde el barrel de su feature.
3. Agregar el `dynamic()` import + el adaptador en `ENTITY_DRAWERS` (`lib/entity-drawers.tsx`).
4. Verificar que el `label` coincide con `ENTITY_REGISTRY` (entity-identity.md).

---

## 3. `DocumentRefLink` — enlace a otro documento (ADR-0168)

**Archivo:** `frontend/features/documents/components/DocumentRefLink.tsx`
**Import:** `import { DocumentRefLink } from '@/features/documents'` (en tablas: value kind `docRef`)

Único enlace a «otro documento». Es un `<a href>` real construido con `useDocumentLink()` (`@/hooks/useNavigator`):

```tsx
<DocumentRefLink documentRef={line.source_document} />
<DocumentRefLink label="sales.saleorder" id={123} display="OV-123" />
```

| Interacción | Resultado |
|-------------|-----------|
| clic | `useNavigator().open(ref)`: pestaña sobre la página actual (sin ficha → página de fondo del tipo) |
| ctrl / cmd / shift / clic central | el navegador sigue `href` = `{fondo}?open={label}:{id}` (otra pestaña del navegador) |
| tipo que la app no sabe abrir (`isNavigable` falso) | texto plano |

El clic no se propaga a la fila que lo contiene. Los enlaces llevan `data-document-link`: la guarda de salida de
`GlobalModalProvider` no los intercepta (abren en sitio y pasan por la guarda allí). `SourceDocumentLink` y
`useOpenDocument` se eliminaron (ADR-0168, PR 2).

---

## 4. Checklist de Drawer CRUD canónico (Template)

Todos los drawers deben adherirse a esta estructura unificada:

- [ ] Usa `useDrawerMode({ mode: modeProp, initialData })` (no resolución inline de modo)
- [ ] Usa `useDrawerIdentity` para título, subtítulo e icono
- [ ] Usa `formDrawerWidth(complexity, !!initialData?.id)` con la complejidad correcta (ver §4.1 tabla)
- [ ] Reset de form: `useInitializeDrawerForm` (layout effect con reset key `open` + id; sin `form.reset()` durante render ni `useEffect` después del paint) — ver [component-state-sync.md](./component-state-sync.md)
- [ ] Mutaciones: usa hook dedicado `use*Mutations()` (ej. `useCategoryMutations`) que invoca `markLocalMutation()` e `invalidateCrossFeature()`. Cero `api.*()` directos en el componente.
- [ ] Layout: `FormSplitLayout` para drawers sin tabs; `DrawerLayout` con `tabs` para drawers con historial / analytics / libros (ver §4.1)
- [ ] `contentDisabled={isView}` en `DrawerLayout` o `FormSplitLayout` para deshabilitar en modo vista (no per-campo) — ver nota importante en §4.1
- [ ] Tabs de historial/analytics/libros con `hidden: !entityId` — no visibles en modo `create`
- [ ] `<form>` aísla solo el contenido del tab de edición; `DrawerLayout` va **fuera** del `<form>`
- [ ] No poner padding en el elemento `<form>` — el layout ya aplica `p-6` (ver §4.1)
- [ ] `FormFooter` canónico (o ausente si drawer read-only)
- [ ] `<Drawer fillContent contentClassName="p-0">` cuando usa `FormSplitLayout` o `DrawerLayout`
- [ ] Sin `className="h-[90vh]"` ni alturas fijas en `<Drawer>`
- [ ] Sin `bg-card` en `contentClassName` del `<Drawer>` — `DrawerLayout` lo aplica internamente
- [ ] Sidebar de actividad: `EntitySidebar` de `@/features/comments` (no `ActivitySidebar`, obsoleto)
- [ ] Callbacks estandarizados: Usa `onSuccess` (no `onSaved`, no `onUpdate`)
- [ ] Cierre tras guardar **dentro** del callback de `form.handleSubmit` (`await` de la mutación → `onSuccess` → cerrar). Un guardado que pide confirmación vuelve a entrar con `form.handleSubmit(save)()` desde el modal (ver §5, guarda)
- [ ] Registrado en `ENTITY_DRAWERS` si necesita apertura global desde link

---

## 4.1 Directrices de layout visual unificado

> Estas reglas aplican a **todos** los drawers CRUD del sistema. Su objetivo es garantizar consistencia visual cuando un drawer se abre como overlay (desde `openEntity`, desde otro drawer, o en modo `embedded`). Cuando el drawer se abre vía `EntityPanelTab` (el camino canónico desde lista), `EntityPanelTab` lo renderiza a tamaño completo independientemente de `defaultSize`.

### Los dos patrones de layout

`DrawerLayout` es el único componente de layout dentro de un drawer. `FormSplitLayout` es un **shim de compatibilidad** que delega a `DrawerLayout` sin tabs y con `noPadding`. Código nuevo puede usar cualquiera de los dos según la tabla:

| Caso | Componente | Notas |
|---|---|---|
| Sin tabs, con/sin sidebar de comentarios | `FormSplitLayout` | Interfaz más concisa; compat con código existente |
| Con tabs (historial, libro mayor, etc.) | `DrawerLayout` con `tabs` | Control completo por tab |
| Sin tabs, sin sidebar (casos excepcionales) | `DrawerLayout` directamente | `children` sin prop `tabs` |

> **`FormSplitLayout` pasa `noPadding` a `DrawerLayout`** — desactiva el `p-6` automático. El padding del área de contenido debe venir del `className` prop de `FormSplitLayout`, no del elemento `<form>`.

### Padding automático

`DrawerLayout` aplica `p-6` automáticamente al área de contenido (con o sin tabs) salvo que se indique `noPadding`. Esto significa:

- **`DrawerLayout` con tabs** — cada tab recibe `p-6` por defecto; usar `noPadding: true` en el tab para contenido full-bleed (tablas, libros). No poner padding en `<form>`.
- **`DrawerLayout` sin tabs** — el área `children` recibe `p-6` por defecto. No poner padding en el hijo.
- **`FormSplitLayout`** — `noPadding` activado; controlar padding vía `className` en el propio `<FormSplitLayout>`, **no en `<form>`**.

```tsx
// ✅ FormSplitLayout — padding en el componente
<FormSplitLayout
    className="space-y-6 p-6"
    sidebar={<EntitySidebar entityId={id} entityType="warehouse" />}
    showSidebar={!!id}
    collapsible
    collapseStorageKey="erpgrafico.drawer.sidebar.warehouse"
>
    <form id="warehouse-form" onSubmit={form.handleSubmit(onSubmit)}>
        {/* campos — sin padding aquí */}
    </form>
</FormSplitLayout>

// ✅ DrawerLayout con tabs — padding automático por tab
const formContent = (
    <form id="entity-form" onSubmit={form.handleSubmit(onSubmit)}>
        {/* campos — sin padding aquí */}
    </form>
)

<DrawerLayout
    contentDisabled={isView}
    tabs={[
        { value: "form",    label: "Ficha",    icon: Book,         content: formContent },
        { value: "history", label: "Historial", icon: ShoppingCart, content: historyTable, noPadding: true, hidden: !entityId },
    ]}
    rightRail={entityId ? <EntitySidebar entityId={entityId} entityType="product" /> : undefined}
    rightRailCollapsible
    rightRailStorageKey="erpgrafico.drawer.sidebar.product"
/>

// ❌ Incorrecto — form envuelve el DrawerLayout
<form onSubmit={...}>
    <DrawerLayout tabs={[...]} />
</form>

// ❌ Incorrecto — padding en el form (FormSplitLayout path)
<FormSplitLayout sidebar={...} showSidebar={...}>
    <form className="space-y-6 px-6 pb-6 pt-6">{/* ... */}</form>
</FormSplitLayout>
```

### Deshabilitar en modo vista

Usar `contentDisabled={isView}` en `DrawerLayout` o `FormSplitLayout`. Esto envuelve el workspace central en `<fieldset disabled>` sin afectar los rails (sidebar de comentarios sigue activo en modo vista, ADR-0111). El `disabled` per-campo solo aplica como override para campos editables en modo vista (caso excepcional).

> **No usar `<fieldset disabled>` manualmente** alrededor del contenido — eso afectaría al sidebar de comentarios que debe permanecer interactivo.

### Visibilidad de tabs en modo creación

Los tabs que requieren una entidad existente deben ocultarse en modo `create`:

```ts
{ value: "sales",   hidden: !entityId, ... }
{ value: "ledger",  hidden: !entityId, ... }
{ value: "credit",  hidden: !entityId, ... }
```

El tab del formulario principal es siempre visible.

### Tamaño (`formDrawerWidth`)

> Aplica cuando el drawer se abre como overlay. `EntityPanelTab` ignora `defaultSize` y lo muestra a tamaño completo.

| Tipo de drawer | `complexity` | Base / Con sidebar |
|---|---|---|
| Ficha maestra con múltiples tabs de historial (Contacto, Proveedor) | `"master"` | 75% / 90% |
| Formulario con tabs auxiliares (Cuenta Contable, Producto) | `"complex"` | 50% / 65% |
| Formulario con sidebar de comentarios | `"medium"` | 40% / 55% |
| Formulario simple sin sidebar | `"simple"` | 30% / 45% |

Un drawer con tabs de historial o libro mayor merece al menos `"complex"` — no usar `"medium"` para drawers que necesitan espacio para tablas.

### `<Drawer>` props de contenedor

```tsx
<Drawer
    fillContent                                            // siempre con DrawerLayout/FormSplitLayout
    contentClassName="p-0"                                 // siempre — quita el padding por defecto del Sheet
    // Sin className="h-[90vh]" — height la gestiona Sheet via maxSize
    // Sin bg-card en contentClassName — DrawerLayout lo aplica internamente
>
    <FormSplitLayout ...> / <DrawerLayout ...>
</Drawer>
```

---

## 5. Relación con los query params (`?selected` / `?detail`)

| Mecanismo | Para qué | Deep-linkeable | Estado |
|-----------|----------|:---:|--------|
| `?selected={id}` ([ADR-0020](../10-architecture/adr/0020-modal-on-list-edit-ux.md)) | editar desde lista / Universal Search | ✅ | **canónico** |
| `openEntity(label, id)` (este contrato) | abrir un drawer de entidad desde cualquier componente (badge, source link, acción de fila sin deep-link) | ❌ (en memoria) | **canónico** |
| `?detail={id}` (cableaba `TransactionViewModal`) | ver documento (solo lectura) | ✅ | **deprecado** — usar `openEntity(label, id)` con `mode='view'` |

> La superficie que monta `?selected` (modal centrado vs drawer embebido) es surface-agnostic — ver
> [ADR-0027](../10-architecture/adr/0027-basedrawer-crud-forms.md). `openEntity` siempre monta el
> drawer registrado en `ENTITY_DRAWERS`.

### 5.2 Drilldown de documento: navegar vs apilar

Las superficies de drilldown documental (filas del tab Relaciones, `DocumentRefLink`, la celda `docRef` y el
buscador universal) delegan en **un solo punto**: `useNavigator()` (`@/hooks/useNavigator`, ADR-0168, §2.2.1).
Ninguna superficie decide por su cuenta.

**Drill-down** ([ADR-0100](../10-architecture/adr/0100-document-drilldown-stack-without-navigation.md), sin flag):

- Con ficha registrada: **apilar** con `openEntity(label, id, undefined, undefined, { display })`. La lista de
  origen, el módulo y la URL **no cambian**; "Volver a …" regresa al documento anterior.
- Sin ficha registrada: `go(ref)`, a la página de fondo del tipo.

El enlace hacia afuera es `hrefFor(ref)` = `{fondo}?open={label}:{id}`; `DocumentRef.url` ya no se usa para navegar.
Predicado: `isNavigable(label)` en `@/lib/document-navigation`.

**Guarda de cambios sin guardar (siempre activa).** Un formulario de drawer con cambios pendientes bloquea abrir
otro documento, "Volver", cerrar y salir de la página hasta elegir *Guardar y continuar*, *Descartar y continuar*
o *Seguir editando* (`UnsavedChangesDialog`). Los drawers con formulario la reciben gratis vía
`useInitializeDrawerForm`; el resto de rutas (`useNavigator().go`, `useCreatePanelRoute`) pasan por
`runGuarded` de `GlobalModalProvider`.

**El cierre del guardado no pasa por la guarda solo si ocurre durante el envío.** `useDirtyGuard` cuenta el
formulario como limpio mientras corre el callback de `form.handleSubmit` (el espejo de `isDirty` llega un render
tarde). Si el drawer cierra fuera de esa ventana — `setTimeout`, `mutate(…, { onSuccess })` sin `await`, o un
guardado lanzado desde un modal de confirmación — la guarda ve el formulario sucio, muestra *Cambios sin
guardar* y la pestaña no se cierra (y *Guardar y continuar* reenvía). En desarrollo el provider lo avisa con
`console.warn("[useDirtyGuard] …")` cuando bloquea a menos de 1 s del fin de un envío del mismo formulario.

### 5.1 Detalle de entidad = overlay siempre-recargable (reglas de foco y URL)

El detalle de una entidad **no** es una página canónica: es la **lista + overlay** apuntado por
`?selected={id}` ([ADR-0020](../10-architecture/adr/0020-modal-on-list-edit-ux.md)). Estas reglas
son las que lo hacen operar como un detalle real (DET-02):

**URL / deep-link**

- La URL canónica de un detalle es SIEMPRE la lista con `?selected={id}`. No hay ruta de detalle
  que renderice contenido: `/contacts/1` es un `redirect()` server-side a `/contacts?selected=1`.
- Al incorporar una entidad con detalle: un server component en `app/(dashboard)/<módulo>/[id]/page.tsx`
  que hace `redirect(`${listUrl}?selected=${id}`)` (ver `contacts/[id]/page.tsx`).
- `clearSelection` (cierre) usa `router.replace` — sin entrada de historial falsa. Cambiar de
  `?selected=a` a `?selected=b` convive con la historia de la lista (back/forward de la lista, no
  del overlay).

**Recarga / "siempre-recargable"**

- Las pestañas no se serializan en la URL (ADR-0152): un F5 vuelve a la lista. Para compartir o recargar un registro
  se usa su enlace `?open=label:id` (ADR-0168); la ficha lo carga con `useRecordById`.

**Foco**

- Abrir el overlay (clic de fila o deep-link): el foco entra en el drawer (primer campo /
  encabezado). La primitiva `Sheet` (Radix Dialog) aplica `aria-modal` y body-scroll-lock.
- Cerrar (Escape / X / click-outside): el foco vuelve al trigger de la lista que lo abrió. Si el
  overlay se abrió por deep-link (sin trigger), el foco vuelve al primer foco útil de la lista.
- Navegar entre ids mantiene el foco dentro del drawer.

**Título / bookmarks**

- `document.title` de la lista debe reflejar la entidad seleccionada (p.ej. "Cliente #123 —
  Contactos") para que bookmarks y links compartidos sean legibles al reabrir.

> Estas reglas son surface-agnostic (modal centrado vs drawer embebido) — [ADR-0027](../10-architecture/adr/0027-basedrawer-crud-forms.md).

---

### 5.3 Abrir por escaneo de código interno (ADR-0166 / ADR-0167)

- Formato `ERP<código><id>` (solo `[A-Z0-9]`); fuente única `lib/document-scan.ts` (`SCANNABLE_DOCUMENTS`, `parseDocumentScan`, `buildDocumentScanCode`). Escaneables hoy: `OV` → `sales.saleorder`, `OT` → `production.workorder`.
- Dashboard: `useDocumentScanner` (en `DashboardShell`) llama `openEntity(label, id)`; no actúa con el foco en un campo editable; código `ERP…` desconocido o sin drawer → toast de error.
- POS (layout propio, sin el detector global): `usePosDocumentScan` en el buscador; OV → `SalesOrdersModal` con `initialOrderId`; OT → su OV.
- Impresos: `<DocumentCode label id />` de `@/components/shared`: Code 128 por defecto o QR según `NEXT_PUBLIC_DOCUMENT_CODE_SYMBOLOGY` (ADR-0167).
- Registrar un tipo nuevo: entrada en `SCANNABLE_DOCUMENTS` + drawer en `ENTITY_DRAWERS` (+ `EntityPrefix` en backend si su PDF lleva QR).

## 6. Anti-patrones

| Anti-patrón | Correcto |
|-------------|----------|
| Reimplementar un modal/drawer local para ver un documento origen | `DocumentRefLink` o `useNavigator().open` |
| `<TransactionViewModal>` (eliminado) | drawer de entidad en modo `view` vía `openEntity` |
| Importar un `*Drawer` y montarlo a mano para drill-down genérico | registrar en `ENTITY_DRAWERS` + `openEntity` |
| Página de detalle propia que renderiza contenido (`[id]/page.tsx` con UI) | server `redirect('${listUrl}?selected=${id}')` (ADR-0020, §5.1) |
| Cerrar el overlay con `router.push` (deja historial falso) | `onOpenChange(false)` de la pestaña / `useCreatePanelRoute().close` |
| `label` distinto entre `ENTITY_DRAWERS` y `ENTITY_REGISTRY` | misma clave `app.model` en ambos |
| Drawer de entidad sin `mode` (dos componentes view/edit separados) | un drawer con `mode?: DrawerMode` |
| Calcular modo manualmente: `mode ?? (initialData ? "view" : "create")` | Usar `useDrawerMode({ mode, initialData })` |
| Combinar `initialData` con fetch interno (`useQuery` dentro del drawer) | Elegir UNA estrategia: O `initialData`, O fetch con `id` |
| `handleClose*` / `isCreateOpen` + `router.replace` escritos en cada vista | `useCreatePanelRoute` (creación) + `EntityPanelTab` |
| Adaptador con aliases: `<Drawer accountId={id} onSaved={onSuccess} />` | Estandarizar props en el Drawer a `id` y `onSuccess` |
| Cerrar tras guardar con `setTimeout(() => onOpenChange(false), …)` o en `mutate(…, { onSuccess })` sin `await` | `await` de la mutación y cerrar dentro del callback de `handleSubmit` |
| Modal de confirmación que llama `save(pendingValues)` directo | `onConfirm={() => void form.handleSubmit(save)()}` |
| `className="h-[90vh]"` u otras alturas fijas en `<Drawer>` | Omitir; `Sheet`/`fillContent` gestionan el alto — afecta EmployeeDrawer, ContactDrawer, ProductDrawer (§4.1) |
| `<form>` envolviendo todo el `DrawerLayout` con sus tabs | `<form>` solo en el tab de edición; `DrawerLayout` fuera del form — afecta EmployeeDrawer, ContactDrawer, ProductDrawer (§4.1) |
| `disabled={isViewMode}` campo a campo para modo vista | `contentDisabled={isView}` en `DrawerLayout`/`FormSplitLayout`; no usar `<fieldset>` manual que rompe sidebar (§4.1) |
| Tabs de historial/analytics visibles durante `create` (sin entidad) | `hidden: !entityId` en cada tab que requiere entidad existente (§4.1) |
| `bg-card` en `contentClassName` del `<Drawer>` | Omitir; `DrawerLayout` aplica `bg-card` internamente — afecta AccountDrawer, UserDrawer, EmployeeDrawer (§4.1) |
| Padding (`px-6 pb-6 pt-6`) en el elemento `<form>` dentro de `FormSplitLayout` | Padding en `className` de `FormSplitLayout`, no en `<form>` — `FormSplitLayout` desactiva el auto-padding (§4.1) |
| `formDrawerWidth("medium", ...)` en un drawer con tabs de historial/libro mayor | Usar `"complex"` o `"master"` según la tabla de tamaños — afecta AccountDrawer (§4.1) |
| `ActivitySidebar` (componente obsoleto) | `EntitySidebar` de `@/features/comments` |

---

## 7. Cross-references

- ADR de la decisión: [ADR-0028](../10-architecture/adr/0028-entity-drawer-registry.md); pila, "volver" y OV/OC → Hub: [ADR-0080](../10-architecture/adr/0080-document-model-relations-and-navigation.md)
- Documentos relacionados y URL canónica: [document-relations.md](./document-relations.md)
- Primitiva `Drawer` (API, tamaños): [component-drawer.md](./component-drawer.md)
- `DrawerLayout` (layout interno de drawers, tabs, rails, `contentDisabled`): `frontend/components/shared/DrawerLayout.tsx`
- `FormSplitLayout` (shim tabless de `DrawerLayout`): `frontend/components/shared/FormSplitLayout.tsx`
- Sidebar de comentarios: [component-entity-comments.md](./component-entity-comments.md) — `EntitySidebar` de `@/features/comments`
- Identidad de entidad / labels: [entity-identity.md](./entity-identity.md)
- Edición deep-linkeable desde lista: [list-modal-edit-pattern.md](./list-modal-edit-pattern.md)
- Superficie modal vs drawer: [ADR-0027](../10-architecture/adr/0027-basedrawer-crud-forms.md)

### Drawers con desvíos conocidos (pendiente de ajustar al código)

| Drawer | Desvíos |
|--------|---------|
| `ContactDrawer` | `h-[90vh]`, `<form>` envuelve `DrawerLayout`, tabs de historial visibles en create |
| `EmployeeDrawer` | `h-[90vh]`, `bg-card` en `contentClassName`, `<form>` envuelve `DrawerLayout` |
| `ProductDrawer` | `h-[90vh]`, `<form>` envuelve `DrawerLayout` |
| `AccountDrawer` | `bg-card` en `contentClassName`, `formDrawerWidth("medium")` con tab de libro mayor, padding en `<form>` |
| Drawers con `FormSplitLayout` (CategoryDrawer, TreasuryAccountDrawer, JournalEntryFormDrawer, PosTerminalDrawer, …) | Padding en `<form>` en lugar de en `className` de `FormSplitLayout` |

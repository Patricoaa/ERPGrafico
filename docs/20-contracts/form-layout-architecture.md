---
layer: 20-contracts
doc: form-layout-architecture
status: active
owner: frontend-team
last_review: 2026-12-02
changelog:
  - 2026-12-02: ADR-0172 (#448). §1 explicita la exclusión de celdas de tabla (`<TableCell>` / `<td>`, controles inline en `FormLineItemsTable` y `FormItem` compacto) en `form-surfaces.contract.test.ts`.
  - 2026-12-02: ADR-0172. §1 grillas de 4 y 12 columnas con un solo gap (`FormGrid`), §4 escala única 4 / 16 / 32 / 24 px y margen del cuerpo del drawer (`FormStack`), se retiran `FormSection` y `FormSplitLayout` (§5 y §6; el riel lo pone el marco del drawer, ADR-0170) y se cita la prueba de contrato `form-surfaces.contract.test.ts`.
  - 2026-05-26: §4/§6/§7 corregido: padding y anti-patrón ahora mencionan Drawer además de BaseModal. §5 ActivitySidebar: regla “Dentro de BaseDrawer” reemplazada por “Drawer de solo lectura”. Sección §6/§7: “BaseModal” generalizado a “Drawer o BaseModal”. Ver [component-drawer.md](./component-drawer.md) para API de Drawer.
  - 2026-05-26: §8 reescrito. API por string (`FORM_WIDTHS.X.Y`) reemplazada por helpers tipados `formDrawerWidth()` / `formModalSize()`. Migrados 15 callers; eliminados ~24 accesos rotos por casing. Tier `special` renombrado a `micro`; añadido tier `master`. Drawer y BaseModal usan ahora helpers distintos (no se puede pasar `%` a BaseModal).
  - 2026-04-25: Agregado contrato completo de ActivitySidebar (§5). Reglas de cuándo usar, posición, separadores, entityType válidos. Corrección de padding §4 (px-1→px-4). FormFooter obligatorio en §7.
stability: contract-changes-require-ADR
preconditions:
  - component-form-patterns.md
  - component-visual-hierarchy.md
---

# Form Layout Architecture

Este contrato define las reglas estructurales para organizar componentes **dentro** de formularios. Decisión de la escala y de los componentes: [ADR-0172](../10-architecture/adr/0172-ritmo-de-formularios-formstack-formgrid.md). Para decisiones de más alto nivel (qué surface usar, cuándo usar tabs, cuándo derivar a un wizard), ver **[component-form-patterns.md](./component-form-patterns.md)**.

## 1. Grid Systems

Dos grillas y **un solo ritmo** (ADR-0172): el gap entre campos es el mismo en las dos, `--form-gap-field` (16 px a `k = 1`, ver [§4](#4-spacing--separators)).

| Grilla | Dónde | Componente |
| :--- | :--- | :--- |
| 4 columnas | Drawers, modales, wizards, sidebars | `<FormGrid>` (`columns={4}`, por defecto) |
| 12 columnas | Páginas y vistas de pantalla completa | `<FormGrid columns={12}>` |

Cada campo declara su ancho con `<FormGrid.Item span={…}>`: `1 | 2 | 3 | 4 | "full"` en 4 columnas, `1…12 | "full"` en 12. Sin `span`, el `Item` es `"full"`. Un `span` fuera de rango no compila.

**Responsive por contenedor, no por viewport.** `FormGrid` es un `@container`: un drawer es estrecho aunque la pantalla sea ancha. En 4 columnas baja a 2 bajo `@md` y a 1 bajo 22 rem ([ADR-0236](../10-architecture/adr/0236-pulido-por-pantalla-tarjetas-formularios-foco.md)); en 12 columnas baja a 4 bajo `@3xl`. Los umbrales exactos se fijan en la fase 1 midiendo el ancho útil de cada tamaño de drawer.

**Correspondencia de `span` al colapsar:** de 12 a 4 columnas, `ceil(span / 3)`; de 4 a 2, `ceil(span / 2)`; a 1 columna, todo es ancho completo. `FormGrid.Item` no reordena (sin `order`: el orden del DOM es el de lectura y de tabulación) y lleva `min-w-0`.

> **Estado de la implementación (fase 1 del ADR-0172):** `FormStack` y `FormGrid` existen en `@/components/shared`; los roles `--form-gap-field`, `--form-gap-section` y `--drawer-body-pad` están en `globals.css` (utilidades `gap-form-field`, `gap-form-section`, `p-drawer-body`). Los umbrales son los de contenedor de Tailwind: `@xs` (20 rem), `@md` (28 rem) y `@3xl` (48 rem). Con los anchos de `lib/form-widths.ts` a 1366 px de viewport, un drawer `micro` (25 %) y uno `simple` (30 %) quedan en 2 columnas, y desde `medium` (40 %) en 4. Es un cálculo, no una medición en navegador: falta confirmarlo visualmente. `form-surfaces.contract.test.ts` exige `FormStack` / `FormGrid` en todo contenedor de campos; los archivos que aún escriben `space-y-*`, `gap-*` o `grid-cols-*` están en su lista congelada y se migran en las fases 2 a 4. Un `span` que no cabe en 4 columnas se trata como ancho completo y avisa en desarrollo (los tipos aceptan 1–12 para poder compartir `FormGrid.Item` entre las dos grillas).

**Fuera de la grilla.** Una tabla de líneas (`FormLineItemsTable`), una colección o una fila de solo lectura (`Section.Row`, `DocumentFieldGrid`) no son campos: se colocan como hijos de un `FormStack` o como `FormGrid.Item span="full"` y escriben su propio espaciado interno. En particular, dentro de una celda de tabla (`<TableCell>` o `<td>`) se admite `flex` compacto (`gap-1`, p. ej. selector inline + variante en `BOMDrawer`) o `FormItem` compacto (`space-y-0`, p. ej. `AccountingLinesTable`), por lo que `form-surfaces.contract.test.ts` excluye el interior de `<TableCell>` y `<td>`. Fuera de tablas, un campo con un control auxiliar al lado (botón de acción, unidad) va dentro de un solo `FormGrid.Item`, con su `flex` interno; no se parte en dos celdas.

---

## 2. Standard Field Widths (4-Column System)

Los campos deben tener un ancho proporcional a los datos que contienen y su importancia.

| Data Type | Standard Span | Rationale |
| :--- | :--- | :--- |
| **Primary Names / IDs** | `col-span-3` or `Full` | High visibility, usually contains long text. |
| **Short Metadata** (Priority, Code) | `col-span-1` | Compact data. Use `font-mono` and `font-black`. |
| **Entity Selectors** (Product, Account) | `col-span-3` or `Full` | Needs room for names and internal badges. |
| **Standard Selects** (Status, Category) | `col-span-1` or `col-span-2` | Depends on text length of options. |
| **Dates / Times** | `col-span-2` | Standard width for consistency with other date fields. |
| **Price / Quantity** | `col-span-1` | Always `font-mono font-black`. If paired, use 1:1 ratio. |
| **Boolean Toggles** (Notched) | `col-span-1` to `Full` | Description left, Switch right. Use border-dashed if inactive. |
| **Text Areas / Notes** | `Full` | Maximum room for multi-line text. |

---

## 3. Semantic Ordering (The Layered Approach)

Seguir este orden dentro del flujo vertical del formulario para mejorar la cognición del usuario:

### Layer 1: Scope & Context (The “What”)
- **Components**: Name, Code, Product, Category, Customer.
- **Goal**: Identify the entity being created/edited.

### Layer 2: Configuration & Parameters (The “How”)
- **Components**: Quantities, Rules, Filters, Types, Methods.
- **Goal**: Define the logic of the action.

### Layer 3: Results & Impacts (The “Outcome”)
- **Components**: Price (Net/Gross), Discounts, Totals, Taxes.
- **Goal**: Show the immediate effect of the configuration.

### Layer 4: Lifecycle & Metadata (The “When/Status”)
- **Components**: Validity dates, Active/Inactive status, Internal notes.
- **Goal**: Manage state and history.

---

## 4. Spacing & Separators

Una sola escala para todas las superficies de formulario (ADR-0172). Los valores son roles de `globals.css` sobre `--u`, igual que `--control-h-*` (ADR-0142), y siguen el dial de densidad y puntero: valen a `k = 1` y con puntero táctil (`k = 1,125`) crecen un 12,5 %.

| Capa | Valor (`k = 1`) | Quién lo decide |
| :--- | :--- | :--- |
| Etiqueta → control | 4 px | `Labeled*` |
| Entre campos | 16 px (`--form-gap-field`) | `FormStack` / `FormGrid` |
| Entre secciones | 32 px (`--form-gap-section`) | `<FormStack level="sections">` |
| Margen del cuerpo de un drawer | 24 px (`p-6`, `--drawer-body-pad`) | El marco (`EntityDrawer`) |

- **Un drawer no escribe `space-y-*` ni `gap-*` con un número** entre campos o secciones: usa `FormStack` y `FormGrid`. Hasta la fase 1 del ADR-0172 se aceptan `space-y-4` / `gap-4` entre campos y `space-y-8` entre secciones.
- **El gap de 16 px es el de reposo.** Un error o una ayuda en línea pertenecen al campo y empujan los campos de abajo.
- **Margen del cuerpo:** lo pone solo el marco. Ningún cuerpo ni pestaña de un drawer añade `p-*`, `px-*` ni `py-*` en su elemento raíz; no existen `noPadding`, `flush` ni `contentClassName` con padding, y las colecciones llevan el mismo margen que el resto. `DrawerLayout` no se anida.
- **`Section.Header spaced`** (`pt-4`) no se usa dentro de un `FormStack`: sumaría 16 px a los 32 px de la escala.
- **Pie fijo:** el pie (`FormFooter`) es hermano del área desplazable dentro de la columna del drawer, no la cubre: un campo enfocado nunca queda bajo el pie y no hace falta `scroll-padding-bottom` (ADR-0172, fase 1).

> **Anti-patrón «double padding»:** añadir un `div p-6` dentro de un cuerpo que el marco ya envuelve con `p-6` da 48 px, y agregarlo solo en creación hace que el formulario cambie de margen al guardar. La prueba `entity-drawers.body.contract.test.ts` falla con el archivo y la línea.

**Prueba de contrato.** El ritmo de los campos lo vigila `form-surfaces.contract.test.ts` en todas las superficies; el margen y los escapes de los drawers los vigila `entity-drawers.body.contract.test.ts` (ver [component-entity-drawer.md](./component-entity-drawer.md) §«Prueba de contrato»).

---

## 5. Form Structure Components

### FormSection y FormSplitLayout (retirados)

`FormSection` se reemplazó por `Section` / `Section.Header` (ADR-0136) y `FormSplitLayout` por el riel del marco `EntityDrawer` (ADR-0170): el riel de comentarios y actividad lo pone el marco cuando existe `record.id`, y el drawer no lo monta. Ya no se documenta su API aquí.

### ActivitySidebar 🟢

Sidebar de auditoría que muestra el historial de cambios de una entidad (via Django Simple History). Solo se usa en superficies que no usan `EntityDrawer` (por ejemplo un modal con pestañas): en un drawer de entidad el riel lo pone el marco (ADR-0170).

```tsx
<ActivitySidebar entityId={initialData.id} entityType="employee" />
```

| prop | type | required | default | notes |
|------|------|----------|---------|-------|
| `entityId` | `number \| string` | ✅ | — | PK de la entidad — nunca pasar si no existe aún |
| `entityType` | ver tabla abajo | ✅ | — | Tipo registrado en Django Simple History |
| `title` | `string` | ❌ | `"Actividad"` | Título del header interno del sidebar |
| `className` | `string` | ❌ | `""` | Solo para spacing overrides puntuales |

#### Valores válidos de `entityType`

| Valor | Entidad |
|:------|:--------|
| `product` | Producto |
| `contact` | Contacto |
| `sale_order` | Orden de venta |
| `purchase_order` | Orden de compra |
| `invoice` | Factura |
| `payment` | Pago |
| `sale_delivery` | Despacho |
| `purchase_receipt` | Recepción de compra |
| `user` | Usuario |
| `company_settings` | Configuración de empresa |
| `work_order` | Orden de trabajo |
| `journal_entry` | Asiento contable |
| `stock_move` | Movimiento de stock |
| `pricing_rule` | Regla de precio |
| `reordering_rule` | Regla de reabastecimiento |
| `treasuryaccount` | Cuenta de tesorería |
| `bank` | Banco |
| `paymentmethod` | Método de pago |
| `terminal` | Terminal POS |
| `category` | Categoría |
| `warehouse` | Bodega |
| `uom` | Unidad de medida |
| `uom_category` | Categoría de UoM |
| `attribute` | Atributo de variante |
| `account` | Cuenta contable |
| `bank_journal` | Diario bancario |
| `employee` | Empleado |
| `salaryadvance` | Anticipo de sueldo |

> Si una entidad nueva necesita historial, agregar su valor aquí **y** registrar el modelo en Django Simple History. Son dos cambios coordinados.

#### ¿Cuándo usar ActivitySidebar?

| Condición | Decisión |
|:----------|:---------|
| Modo **edición** con `initialData?.id` o `entity?.id` definido | ✅ Siempre mostrar |
| Formulario de categoría **Estándar, Complejo o Ficha Maestra** | ✅ Válido |
| Modo **creación** (sin ID todavía) | ❌ Nunca — no hay historia que mostrar |
| Formulario **Micro o Simple** (1–6 campos) | ❌ No — ocupa demasiado espacio relativo |
| Dentro de `GenericWizard` | ❌ No — los wizards no tienen modo edición |
| Dentro de `ActionConfirmModal` | ❌ No — no es un formulario |
| Dentro de `Drawer` de solo lectura (sin formulario) | ❌ No — ya es una subvista; usar solo en formularios CRUD editables |

#### Posición en el layout

El sidebar **siempre** ocupa el lado derecho del área del formulario; no se debe mover ni reposicionar manualmente.

```
Superficie sin EntityDrawer (p. ej. BaseModal)
  └─ TabBar [opcional]
       └─ TabBarContent
            ├─ form (izquierda, flex-1, scrollable)
            └─ ActivitySidebar     ← SIEMPRE derecha, w-72, fijo
```

- **Ancho fijo**: `w-72` (288 px). No modificar.
- **Responsive**: el sidebar es `hidden lg:flex` — en pantallas < lg no se muestra. No añadir fallback visible.
- **Scroll**: el sidebar tiene su propio `ScrollArea` interno; el área del formulario tiene el suyo. Ambos son independientes.

> En un drawer de entidad el riel lo pone el marco (`EntitySidebar`, ADR-0111 y ADR-0170) y `ActivitySidebar` no se monta a mano. Esta sección solo aplica a superficies que no usan `EntityDrawer`.

### FormFooter 🟢

Layout estandarizado para el footer de formularios y modales.

```tsx
<FormFooter
    leftActions={<DangerButton onClick={handleDelete}>Eliminar</DangerButton>}
    actions={
        <>
            <CancelButton onClick={close} />
            <SubmitButton loading={isPending}>Guardar</SubmitButton>
        </>
    }
/>
```

| prop | type | required | default | notes |
|------|------|----------|---------|-------|
| `actions` | `ReactNode` | ✅ | — | Acciones principales (derecha): Cancel + Submit |
| `leftActions` | `ReactNode` | ❌ | — | Acciones secundarias/peligrosas (izquierda): Delete, Void |
| `className` | `string` | ❌ | — | Clases adicionales |

**Reglas de footer:**
- **Primary Action**: `SubmitButton`.
- **Secondary**: `CancelButton` (Outline/Ghost) a la izquierda del primary.
- **Contextual**: Danger actions (`DangerButton`) al extremo izquierdo.
- **Typography**: Todos los botones deben ser `font-black text-[10px] uppercase tracking-widest`.

---

## 6. Drawers de entidades

El cuerpo de un drawer de entidad lo arma `EntityDrawer` con uno de sus arquetipos (`catalog`, `master`, `record`, `ledger`; los documentos usan `DocumentSheet`). El marco fija lado, ancho, riel, pie y margen. Ver [component-entity-drawer.md](./component-entity-drawer.md); este contrato solo define el ritmo de los campos dentro de ese cuerpo ([§1](#1-grid-systems) y [§4](#4-spacing--separators)).

---

## 7. Form Footer

Todo formulario en drawer o modal **debe** usar `FormFooter` en la prop `footer` del surface (`Drawer` o `BaseModal`). Nunca usar `<div>` raw.

**Reglas:**
- **Primary Action**: `SubmitButton` — obligatorio a la derecha.
- **Secondary**: `CancelButton` (Outline/Ghost) — obligatorio a la izquierda del primary.
- **Contextual**: `DangerButton` (Delete, Void) — al extremo izquierdo via `leftActions`.
- **Typography**: Todos los botones deben ser `font-black text-[10px] uppercase tracking-widest`.

### Footer estándar (sin acciones peligrosas)

```tsx
<BaseModal
    footer={
        <FormFooter
            actions={
                <>
                    <CancelButton onClick={() => onOpenChange(false)} />
                    <SubmitButton loading={isPending} form="my-form-id">
                        Guardar Cambios
                    </SubmitButton>
                </>
            }
        />
    }
>
```

### Footer con acción peligrosa (izquierda)

```tsx
<BaseModal
    footer={
        <FormFooter
            leftActions={
                <DangerButton onClick={handleDelete} loading={isDeleting}>
                    Eliminar
                </DangerButton>
            }
            actions={
                <>
                    <CancelButton onClick={() => onOpenChange(false)} />
                    <SubmitButton loading={isPending} form="my-form-id">
                        Guardar Cambios
                    </SubmitButton>
                </>
            }
        />
    }
>
```

> ❌ **Forbidden**: `<div className="flex justify-end gap-3">` directo como footer. Siempre `FormFooter`.

> Ver [component-button.md](./component-button.md) para la API completa de `CancelButton`, `SubmitButton` y `DangerButton`.

---

## 8. Form Width Constants

El ancho del contenedor (drawer o modal) se elige según la **complejidad** del formulario — cantidad de campos y secciones — usando los helpers de [`@/lib/form-widths`](../../frontend/lib/form-widths.ts). El sistema absorbe automáticamente el ancho del `ActivitySidebar` (~288 px) cuando el form está en modo edición.

> ⚠️ **No acceder a las constantes por nombre** (ej: `FORM_WIDTHS.complex.edit`). Usar los helpers tipados. El acceso por string crea bugs silenciosos por casing (`COMPLEX` vs `complex`) y por modo (`create` vs `CREATE`).

### Two surfaces, two helpers

| Surface | Helper | Returns | Cuándo |
|---------|--------|---------|--------|
| `<Drawer />` (panel lateral) | `formDrawerWidth(complexity, hasSidebar)` | `string` (`"30%"`, `"55%"`, …) — Drawer acepta `number \| string` en `defaultSize` | Default para formularios CRUD (slide-in lateral). |
| `<BaseModal />` (overlay centrado) | `formModalSize(complexity, hasSidebar)` | token CVA discreto (`"sm"`, `"md"`, `"lg"`, `"xl"`, `"2xl"`) — BaseModal **no** acepta porcentajes | Sólo cuando el form se renderiza como modal centrado en lugar de drawer. |

### Complejidad → ancho

| `FormComplexity` | Field count | Drawer create / edit | Modal create / edit |
|:----------------:|:-----------:|:--------------------:|:-------------------:|
| `"micro"`   | 1 campo (ej: `TransactionNumberForm`, `GroupForm`) | `25%` / `40%` | `xs` / `sm` |
| `"simple"`  | 2–3 campos (ej: `WarehouseForm`, `UoMForm`) | `30%` / `45%` | `sm` / `md` |
| `"medium"`  | 4–6 campos (ej: `AccountForm`, `AbsenceForm`) | `40%` / `55%` | `md` / `lg` |
| `"complex"` | 7+ campos / múltiples secciones / field arrays (ej: `ProductForm`, `PurchaseOrderForm`) | `50%` / `65%` | `lg` / `xl` |
| `"master"`  | Ficha maestra multi-tab (ej: `EmployeeDrawer`) | `65%` / `80%` | `xl` / `2xl` |

La columna **edit** se aplica cuando `hasSidebar` es `true` (presencia del `ActivitySidebar`). Para Drawer es +10–15% absoluto sobre el viewport. Para Modal es un tier discreto arriba.

### Implementation Pattern

#### Drawer (default)

```tsx
// El ancho lo fija el arquetipo de EntityDrawer (formDrawerWidth con y sin riel); solo se pasa `size`.
export function AccountDrawer({ open, onOpenChange, record }: Props) {
  return (
    <EntityDrawer
      archetype="catalog"
      size="medium"
      label="accounting.account"
      record={record}
      open={open}
      onOpenChange={onOpenChange}
      form={{ id: "account-form", pending }}
    >
      {/* secciones y campos: el marco pone el margen, el riel y el pie */}
    </EntityDrawer>
  )
}
```

#### Modal (excepción — cuando el form se renderiza como overlay centrado)

```tsx
import { formModalSize } from "@/lib/form-widths"

export function PurchaseOrderForm({ open, onOpenChange, initialData }: Props) {
  const size = formModalSize("complex", !!initialData)

  return (
    <BaseModal
      open={open}
      onOpenChange={onOpenChange}
      size={size}
      hideScrollArea
      contentClassName="p-0"
      // ...
    >
      {/* form */}
    </BaseModal>
  )
}
```

### Reglas

1. **Type-safe siempre**: nunca volver al acceso por string (`FORM_WIDTHS.X.Y`). Si necesitás un nuevo tier, agregalo a `FormComplexity` en [`lib/form-widths.ts`](../../frontend/lib/form-widths.ts).
2. **No usar `useMemo` para envolver la llamada**: los helpers son funciones puras que retornan primitivas; el overhead de `useMemo` es mayor que el del cálculo.
3. **`hasSidebar` debe coincidir con la presencia real del sidebar**: típicamente `!!initialData?.id` o `!!entity`. Mentir aquí produce drawers con espacio en blanco a la derecha.
4. **Sidebar sólo en modo edición**: ver [§5 ActivitySidebar](#activitysidebar-) — no instanciar en creación.
5. **Si dudás entre dos tiers**, elegí el menor. Es mejor un drawer un poco ajustado que uno desproporcionadamente ancho.

### Why this design (vs. raw px or t-shirt sizes only)

- **Drawer usa `%`** porque los paneles laterales escalan proporcionalmente al viewport (estándar en Linear/Notion/Figma).
- **Modal usa tokens CVA en px** porque los overlays centrados tienen líneas de lectura óptimas en valores absolutos (50–75 ch).
- **Helper functions** (no nested objects) hacen imposible el bug “key mal escrito” (`COMPLEX` vs `complex`) que generó ~24 callers rotos en la primera iteración del sistema.

### Verification Checklist

- [ ] Importé el helper correcto según surface (`formDrawerWidth` o `formModalSize`)
- [ ] Pasé el tier de `FormComplexity` correcto según la cantidad de campos
- [ ] `hasSidebar` refleja la presencia real del `ActivitySidebar`
- [ ] No usé `useMemo` ni constante intermedia para el cálculo
- [ ] El `ActivitySidebar` aparece sólo en modo edición (en un drawer de entidad lo pone el marco)
- [ ] `npm run type-check` pasa sin errores nuevos

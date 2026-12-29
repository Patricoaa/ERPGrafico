---
layer: 20-contracts
doc: component-entity-drawer
status: active
owner: frontend-team
last_review: 2026-12-02
stability: contract-changes-require-ADR
---

# `EntityDrawer` — marco único de los drawers de entidades

> **Decisión:** [ADR-0170](../10-architecture/adr/0170-marco-unico-drawers-de-entidades.md).
> **Código:** `features/_shared/drawer/` (`EntityDrawer`, `EntityDrawer.Tabs`, `summaryTab`, `relationsTab`, `useEntityDrawerMode`, `resolveEntityDrawerMode`, `useEntityRecord`), exportado desde `@/features/_shared`.
> **Backend:** `core.edit_policy.edit_lock`, `core.serializers.mixins.EditLockDetailMixin`.

Todo drawer que muestra **una entidad** (crear, ver o editar un registro) se arma con `EntityDrawer` y uno de sus arquetipos. El drawer solo declara qué entidad es, qué arquetipo usa, qué acciones ofrece y qué va en el cuerpo. El marco resuelve el resto.

Fuera de alcance: wizards ([ADR-0143](../10-architecture/adr/0143-wizard-de-notas-sobre-drawer-layout.md)), el modo incrustado del POS y los formularios de operación (ejecutan una acción, no muestran una entidad). Estos siguen en `Drawer` + `Section`.

## 1. Marco

| Zona | Regla |
|---|---|
| **Cabecera** | El icono, el título y el subtítulo salen de `useDrawerIdentity(label, mode, record)`. `identityOptions` (override) solo con un comentario que lo justifique. `status` → `StatusBadge`. |
| **Menú ⋮** | `DocumentActionsMenu`, con un orden fijo: siguiente paso (`primaryAction`) · `actions` · salida documental (`output`, ADR-0169) · destructivas (`destructive: true`) al final. Las deshabilitadas se muestran igual, con su motivo. Sin acciones, no se renderiza. Las acciones del registro salen de su definición única: `actions={useRecordActions(xActions, ctx, label).forDrawer(record)}` (ADR-0171); no se arman a mano si la fila también las tiene. |
| **Aviso de bloqueo** | Una línea `Banner tone="warning"` con el motivo, solo cuando el registro se muestra en vista. |
| **Pestañas** | `EntityDrawer.Tabs` (underline de `DrawerLayout`). Se recomienda un máximo de 5 visibles (no lo exige la prueba); las vacías van con `hidden`. |
| **Área de trabajo** | En vista sin campos editables, queda dentro de un `fieldset disabled`. El riel, las pestañas y el ⋮ siguen activos. En vista con campos editables, el formulario deshabilita el resto con `ctx.isFieldEditable`. |
| **Margen del cuerpo** | Lo pone solo el marco: `p-6` (`--drawer-body-pad`, 24 px a `k = 1`), igual en todos los arquetipos y también para las colecciones. El cuerpo y las pestañas no añaden `p-*`, `px-*` ni `py-*` en su raíz; no existe `noPadding` ni `DrawerLayout` anidado (ADR-0172). |
| **Riel** | `EntitySidebar` (comentarios y actividad, ADR-0111) cuando `record.id` existe, también en vista. Es colapsable. No aparece al crear ni en `ledger`. |
| **Sin `form`** | Una ficha de lectura (p. ej. el socio) no pasa `form`: no muestra el aviso de edición ni deshabilita el área de trabajo; sus acciones siguen en el ⋮. |
| **Pie** | `FormFooter` con Cancelar · `Crear {título}` / `Guardar cambios`, solo si el drawer pasa `form` y hay algo que guardar. |

## 2. Arquetipos

Árbol de decisión, de arriba abajo:

1. Documento transaccional con ciclo de vida → `document` (`DocumentSheet`, [component-document-sheet.md](./component-document-sheet.md)).
2. Creado por el sistema o una importación, nunca editable → `record`.
3. Lista filtrada de otra entidad → `ledger`.
4. Con datos derivados o más de 6 campos → `master`.
5. Ninguno de los anteriores → `catalog`.

| Arquetipo | Lado · ancho | Cuerpo | Riel | Pie | Editable |
|---|---|---|---|---|---|
| `catalog` | izquierda · `formDrawerWidth(size ?? "simple")` | `Section` + campos, o paneles `WorkbenchPane` (ADR-0264) | sí | sí | según política |
| `master` | izquierda · `master` | `EntityDrawer.Tabs`: `summaryTab` · temas · `relationsTab` | sí | sí | según política |
| `document` | izquierda · `master` | `DocumentSheet` | sí | barra de acciones | sin cambios (ADR-0083) |
| `record` | izquierda · `size ?? "complex"` | `Section.Row variant="stat"` + `relationsTab` | sí | no | nunca |
| `ledger` | abajo · `75vh` | `Collection` (+ `MetricStrip` si hay totales) | no | no | nunca |

## 3. Modo

`resolveEntityDrawerMode` evalúa estas condiciones en orden y se queda con la primera que se cumple. Lo que no depende del detalle (arquetipo, permiso) va antes de `recordPending`, para que el drawer no cambie de forma cuando el detalle llega:

| Condición | Modo | Motivo |
|---|---|---|
| Sin registro | `create` | — |
| Arquetipo `record` / `ledger` | `view` | `recordLockReason` (solo en `record`) |
| Sin permiso de cambio | `view` | «No tienes permiso para editar {entidad}» |
| Detalle aún no cargado (`recordPending`) | `edit`, `readOnly`, `pending` | — (submit deshabilitado) |
| `edit_lock.locked` | `view` | `edit_lock.reason`; los campos de `mutable_fields` quedan editables |
| En otro caso | `edit` | — |

El permiso es `ENTITY_REGISTRY[label].changePermission` o, si no está declarado, `{app}.change_{model}` derivado del label. Se evalúa con `useAuth().can()` (incluye a los superusuarios).

### `edit_lock` (backend)

```json
{ "locked": true, "code": "posted", "reason": "…", "mutable_fields": ["notes"], "deletable": false, "delete_reason": "…" }
```

- Va solo en las acciones del propio registro: `retrieve`, `create`, `update` y `partial_update` (`EditLockDetailMixin`). Las listas, las acciones de colección (`allowed`…) y el uso anidado (sin vista en el contexto) no lo llevan.
- Un modelo sin `edit_policy` devuelve `locked: false`.
- Una política que consulte relaciones debe anotarse en el queryset, como `annotate_edit_usage` (cero N+1).

### Carga del registro

El marco siempre pide el detalle. En `entity-drawers.tsx`, `RecordDrawer refetch` lo carga con `useRecordById(endpoint, id, { placeholderData: fila })`; un drawer que carga por id usa `useEntityRecord(endpoint, id, fila)`.

- Mientras el detalle carga (o recarga sobre una caché que puede estar vieja) se muestra la fila de la lista y `pending` vale `true`: formulario y guardar deshabilitados.
- Cuando llega el detalle, el formulario se re-inicializa con él si el usuario no lo tocó.
- Si el detalle falla, la fila queda usable (`pending` = `false`).
- Las mutaciones de la entidad invalidan también la clave del detalle (`[endpoint]`).

## 4. API

```tsx
<EntityDrawer
  archetype="catalog"                 // "catalog" | "master" | "record" | "ledger"
  label="inventory.warehouse"         // ENTITY_REGISTRY
  record={warehouse}                  // ausente → creación
  recordPending={pending}
  open={open} onOpenChange={onOpenChange}
  size="simple"                       // FormComplexity; catalog/record
  status={{ value: "ACTIVE" }}        // + label? e intent? si StatusBadge no conoce el valor
  actions={actions} primaryAction={next} output={output}
  form={{ id: "warehouse-form", pending, fields: ["name", "code", "address"] }}
>
  {(ctx) => <WarehouseForm disabledField={(f) => !ctx.isFieldEditable(f)} />}
</EntityDrawer>
```

`children` puede ser un nodo o una función que recibe `{ mode, readOnly, editableFields, isFieldEditable }`.

`boundary="screen"` (opcional) se pasa al `Drawer` cuando el drawer se abre encima de otro (p. ej. `CreditLineDrawer` sobre `TreasuryAccountDrawer`); sin él hereda el ámbito del subárbol.

`showOverlay` (opcional) se pasa al `Drawer` para oscurecer la página detrás cuando el drawer se abre desde un selector (p. ej. crear un contacto desde `ContactCardGrid`); por defecto lo decide `boundary`.

`EntityDrawer.Tabs`: `tabs: (DrawerLayoutTab & { form?: boolean })[]`. En vista solo se deshabilitan las pestañas con `form: true`; Resumen, Relaciones y las colecciones siguen navegables. Pestañas predefinidas:

- `summaryTab(content)` → `{ value: "resumen", label: "Resumen" }`
- `relationsTab(label, id)` → `DocumentRelationsTab`, oculta sin `id`

## 5. Anti-patrones

- Props de escape (`className`, `headerActions`, `footer`, `contentClassName`). Si un drawer no cabe en el marco, se propone un bloque nuevo con un ADR.
- Pasar `mode="view"` para elegir la vista a mano: la vista sale del permiso o de la política, siempre con un motivo.
- Un `fieldset disabled` propio en el formulario.
- `overrideTitle`/`overrideSubtitle` sin una justificación escrita.
- Íconos sueltos en la cabecera o un botón Eliminar en el pie: todas las acciones van al ⋮.

## 6. Migración

| Se retira del drawer | Lo reemplaza |
|---|---|
| `useDrawerMode` y `mode=` | `useEntityDrawerMode` dentro del marco |
| `<fieldset disabled={isView}>` | El área de trabajo del marco |
| `formDrawerWidth`, `side`, `fillContent`, `contentClassName="p-0"` | El preset del arquetipo |
| `FormFooter` + `CancelButton` + `SubmitButton` | `form={{ id, pending }}` |
| `FormSplitLayout` / `DrawerLayout` + `EntitySidebar` | El riel del marco |
| `headerActions` sueltos, Eliminar en el pie | `actions` → ⋮ |
| Pestañas Resumen o Relaciones hechas a mano | `summaryTab` / `relationsTab` |

Estado de la migración: ADR-0170 §Consecuencias.

### Receta `master` (piloto: `ContactDrawer`)

1. `archetype="master"`, `label`, `record`, `recordPending`, `actions={forDrawer(record)}`, `form={{ id, pending, fields }}`.
2. El cuerpo es `EntityDrawer.Tabs` cuando hay registro y el formulario plano en creación.
3. La pestaña con el formulario lleva `form: true` y `forceMount: true` (el pie envía `<id>` desde cualquier pestaña). Las pestañas de historial, colecciones y relaciones **no** llevan `form`: siguen navegables en vista.
4. Las pestañas controladas (`activeTab`/`onTabChange`) permiten cargar datos pesados solo cuando la pestaña está activa (p. ej. la cuenta corriente).
5. Se abre por id con `RecordDrawer … refetch` y los llamadores dejan de pasar `mode=`; `showOverlay` y `boundary` se pasan al marco cuando se abre desde un selector.

## DrawerFrame (ADR-0170, fase 7)

`DrawerFrame` (`@/components/shared`) es el marco visual común: `Drawer` con cabecera, skeleton de carga, error en línea y un aviso opcional sobre el cuerpo. No conoce modos, permisos ni el registro. `EntityDrawer` lo usa tras resolver modo e identidad; `DocumentDrawerShell` lo usa con la identidad y el ⋮ que le pasa cada ficha. No se usa directamente desde un drawer de entidad.

## Formularios de operación y ledgers (ADR-0170, cierre)

- **Formulario de operación** (traspaso, pago, desembolso, registro de crédito, nueva liquidación): `archetype="catalog"` **sin `record`** (creación), con el `label` del registro al que pertenece la operación y `identityOptions` para el nombre de la operación («Traspaso entre Cuentas», «Desembolsar Crédito»). El pie lo pone el marco (`form={{ id, pending, submitLabel, disabled }}`) y no hay modo vista ni aviso de bloqueo, porque no hay registro. El resumen o cálculo en vivo va dentro del cuerpo.
- **Mesa** (ficha del cuadre, ADR-0264): `archetype="catalog"` `size="master"`; el cuerpo es una rejilla de `WorkbenchPane` que llena el alto y cada panel se desplaza solo. Los cambios quedan en un borrador que guarda el pie, con los totales en `form.footerStart`.
- **Ledger** (cuenta corriente de crédito, pagos de remuneraciones): `archetype="ledger"` con `record={{ id }}` del registro consultado; las acciones (PDF, imprimir, registrar pago) van en el ⋮ y se abre desde abajo (75vh). El libro mayor no usa este arquetipo: es una pestaña de la ficha de cuenta, que se abre ahí con la vista `ledger[:desde:hasta]` (ADR-0259).
- **Fuera del marco** (lista cerrada y justificada en `lib/__tests__/drawer-frame.ratchet.test.ts`): wizards, subformularios del checkout y auxiliares que no son registros. Un archivo nuevo que monte `<Drawer>` a mano falla esa prueba.
- La prueba `entity-drawers.frame.contract.test.ts` exige que cada entrada clasificada **renderice** el marco (no basta con nombrarlo).

## Prueba de contrato del cuerpo (ADR-0172)

`entity-drawers.body.contract.test.ts` lee cada drawer del registro (y los libros) con el compilador de TypeScript y comprueba la forma del cuerpo por arquetipo y los escapes. Complementa a la prueba de marco, que solo exige que el marco se renderice.

| Regla | Qué exige |
|---|---|
| `escape-prop` | `EntityDrawer` no recibe `className`, `headerActions`, `footer` ni `contentClassName`, y las pestañas no llevan `className` |
| `hand-made-layout` | el cuerpo no monta `DrawerLayout` ni `fieldset` propios |
| `body-padding` / `no-padding-prop` | la raíz del cuerpo no añade padding; no existe `noPadding` |
| `catalog-*` | sin pestañas, con `Section`, `Section.Header` o paneles `WorkbenchPane`, y `form` |
| `master-*` | `EntityDrawer.Tabs` con al menos 2 pestañas; con `form`, al menos una pestaña `form: true` y `forceMount: true` |
| `record-*` | al menos 2 `Section` con una fila `variant="stat"`; sin `form` |
| `document-*` | `DocumentSheet` con `context`, sección o colección y `status`; sin `form`; si el registro lo genera el sistema (`origin: "system"` en `drawerClassification.ts`) debe ser `record` |
| `ledger-shape` | `Collection` y sin `form`; `MetricStrip` solo si hay totales (no se verifica) |

Los incumplimientos vigentes están congelados en `lib/__tests__/entity-drawers.body.baseline.json`: uno nuevo falla, y uno corregido que sigue en el baseline también (la lista solo se encoge). Para regenerarlo tras una migración: `ENTITY_DRAWER_BODY_BASELINE=1 npx vitest run lib/__tests__/entity-drawers.body.contract.test.ts`. Los mensajes dicen `archivo:línea: regla: motivo; corrección`. El ritmo de los campos lo vigila aparte `form-surfaces.contract.test.ts` ([form-layout-architecture.md](./form-layout-architecture.md) §4).

**Alcance del análisis.** Pasan por las reglas comunes los drawers del registro, los libros y todo archivo de `features/` que monte `<EntityDrawer` (los formularios de operación incluidos). Las pestañas se leen aunque vengan de una constante, de un helper local o de un spread condicional, y el cuerpo se sigue a través de funciones `renderX` del mismo archivo. Un `master` cuyas pestañas no se pueden leer falla con `tabs-unresolved`. Los documentos con `DocumentDrawerShell` se revisan por padding y `className` de pestaña; no se les exige contexto ni estado (el `StatusBadge` va en `headerActions`).

También se siguen los componentes hijos importados con `./`, `../` o `@/` (hasta 2 niveles): el padding de su raíz cuenta como el del cuerpo. Un archivo con más de un `<EntityDrawer>` falla con `multiple-frames` y un `archetype` que no es literal con `archetype-dynamic`, para que ningún caso pase sin ser leído.

**Lo que la prueba aún no cubre:** hijos que vengan de librerías o de más de 2 niveles de componentes, y cuerpos que dependan de un valor calculado en tiempo de ejecución. Un baseline vacío no implica que esos casos cumplan.

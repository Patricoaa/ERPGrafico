---
layer: 20-contracts
doc: component-entity-view
status: active
owner: frontend-team
created: 2026-10-17
last_review: 2026-10-18
stability: stable
adr: 0087
supersedes_for_new_code:
  - component-fields.md
  - component-datatable-views.md (authoring API; visual tokens §10 still apply)
  - component-contracts.md#datacell-primitives (as an authoring surface; DataCell stays the renderer primitive)
depends_on:
  - component-contracts.md
  - component-skeleton.md
  - entity-identity.md
  - document-relations.md
  - export-formats.md
  - pagination-contract.md
  - component-collection-toolbar.md
---

# Contrato: entity-view — presentación de colecciones de una entidad

> **Código:** `frontend/components/entity-view/` (barrel `@/components/entity-view`) · **ADR:** [0087](../10-architecture/adr/0087-entity-view-system.md) · **Especificación completa y justificación:** [`docs/50-audit/Tablascards/06-spec.md`](../50-audit/Tablascards/06-spec.md) · **Guía rápida:** `frontend/components/entity-view/README.md`

Este contrato rige **todo código nuevo o migrado** que presenta una colección de una entidad: tabla, cards, listas embebidas en drawers o fichas y tablas editables de wizards y modales. El sistema anterior (`createEntityFields` + `toColumns()` + `AutoEntityCard` + `DataTable`/`DataTableView`) está **congelado** (§10): sigue funcionando para las pantallas no migradas, pero no admite consumidores, props ni `FieldType` nuevos.

## 1. Las cinco capas

| Capa | Qué decide | API | Dónde vive |
|---|---|---|---|
| 1 · Tipo de valor | Qué **es** el dato (dinero, fecha, referencia…) y cómo se formatea, ordena y pinta | `interface ValueKinds`, `registerValueKind`, `ValueKindSpec` | núcleo: `core/value-kinds.ts` + `kinds/core-kinds.tsx`; extensiones: la feature dueña |
| 2 · Formato | Texto del valor: único para celda, card, subtítulo, orden, nombre accesible y exportación | `format*` puros, `EMPTY = "—"` | `core/formatters.ts` |
| 3 · Definición de entidad | Campos semánticos de la entidad, una sola vez | `defineEntity<T>()`, `f.<kind>()`, `views()`, `.without()` | `features/<f>/entity-view/<entidad>.entity.ts(x)` |
| 4 · Estado de colección | Orden, paginación, selección y estado (headless, TanStack Table) | `useEntityCollection` | `core/use-entity-collection.ts` |
| 5 · Superficie | Layout de tabla, card, modos y edición por lote | `Collection.*`, `EditableCollection`, `CollectionModes`, `EntityViewProvider` | `surfaces/` |

**Regla P5:** la semántica (capas 1–3) se comparte entre superficies; el **layout no**. El orden de columnas y la composición de la card se declaran por separado en `views()`.

## 2. Tipos de valor del núcleo

| Kind | Valor | Opciones (constante o `(row) => …`) | Alineación | Orden |
|---|---|---|---|---|
| `text` | `string \| null` | `tone: "default" \| "secondary"`, `truncate` | start | texto |
| `code` | `string \| number \| null` | `prefix` | start | texto |
| `number` | `number \| DecimalString \| null` | `decimals`, `suffix` | end | numérico |
| `quantity` | `number \| DecimalString \| null` | `uom`, `decimals` | end | numérico |
| `money` | `number \| DecimalString \| null` | `currency` (CLP), `sign: "auto" \| "always" \| "never"` | end | numérico |
| `flow` | `number \| DecimalString \| null` | **`direction`** (`inflow` \| `outflow` \| `neutral`), `currency` | end | con signo |
| `date` | `ISODate \| null` | `time` | start | ISO |
| `dateRange` | `{ from, to } \| null` | — | start | `from` |
| `status` | `StatusValue \| null` (StatusBadge) | `emphasis?: "exception"` (ADR-0207): los estados de atención (intent warning/destructive) conservan el relleno; el resto se dibuja en silencio (`StatusBadge variant="quiet"`, punto fijo + texto) | center | `status` |
| `hubStatus` | fila del documento | **`entity`**, **`caption: StatusValue`** (obligatoria; alimenta texto, orden y exportación, no se dibuja) | start | texto de `caption` |
| `contact` | `{ id, name } \| null` | — | start | `name` |
| `tags` | `readonly string[] \| null` | `domain` | start | texto |
| `progress` | `{ done, total } \| null` | `format: "percent" \| "ratio"` | start | `done/total` |
| `stack` | `{ primary, secondary?, meta? } \| null` | — | start | título en semibold, debajo `secondary · meta` (ADR-0206) |
| `dueDate` | `{ date, open }` | — | start | fecha; mientras `open`, debajo «vencido hace N d» / «vence en N d» / «en N d» (ADR-0208) |

**Gobierno (Puerta B):** un kind entra al núcleo **solo** cuando lo usan ≥3 entidades de ≥2 features. Si no, es una **extensión de la feature** (§3). El conjunto del núcleo lo fija `lib/__tests__/entity-view.contract.test.ts` (`CORE_KINDS`).

## 3. Extensiones por feature (sin tocar el núcleo)

Una extensión tiene tres partes y vive en `features/<dueña>/entity-view/<kind>.kind.tsx`:

1. **Aumentación del módulo** `@/components/entity-view/core/value-kinds` con `interface ValueKinds { miKind: { value; options } }`. Es la única referencia permitida a una ruta interna del sistema, y no es un import.
2. **Registro idempotente** con `registerValueKind("miKind", { format, sortValue?, align?, render, inline? })`. `inline` es un renderer que solo usa contenido de frase (`span`); se usa cuando el valor va dentro de un enlace o botón, como la celda principal. Sin él, ahí se muestra el texto formateado. En el núcleo lo tienen `text` y `code`.
3. **Constructor de campo** `miKind<T>(f, accessor, input)` que llama al registro y devuelve `f.value("miKind", …)`. **Es la única forma pública de declarar el campo**: un campo no puede existir sin su kind registrado (A1).

El constructor se exporta por el **barrel de la feature dueña**. Otra feature lo importa de `@/features/<dueña>`, nunca de `@/features/<dueña>/entity-view/*` (invariante #3; lo bloquea ESLint).

**Si otra feature declara entidades con el kind** (como `docRef`), el constructor va en un módulo **sin imports en tiempo de ejecución** (`<kind>.ts`, solo tipos y `f.value(…)`). Es la **primera** exportación del barrel. El registro (`<kind>.kind.tsx`) se importa como efecto del mismo barrel y se ejecuta al evaluarse. Así, una definición que se evalúa dentro de un ciclo de imports que pasa por el barrel encuentra el constructor inicializado (lote 3a). Llegar al constructor implica evaluar el barrel, y por tanto el registro: se mantiene la garantía A1.

Extensiones vigentes: `docRef` (`@/features/documents`, referencia a documento o entidad con `DocumentRefLink`) y `productPrice` (`features/inventory`, local a productos).

## 4. Definición de entidad

```ts
export const uomEntity = defineEntity<UoM>()((f) => ({
    label: "inventory.uom",                          // etiqueta del ENTITY_REGISTRY: icono, drawer, URL
    fields: {
        name: f.text("name", { label: "Nombre" }),
        ratio: f.number("ratio", { label: "Ratio", decimals: (u) => (Number(u.ratio) % 1 === 0 ? 0 : 3) }),
    },
    facets?: { … },                                  // dimensiones de filtro, independientes de las columnas
    export?: { useExport, formats },                 // hook de la feature (export-formats.md)
    rowId?: (row) => …,                              // por defecto row.id
}))
export const uomViews = uomEntity.views({ table: { … }, card: { … } })
```

Reglas:

- **Archivo:** `features/<feature>/entity-view/<entidad>.entity.ts` (`.tsx` solo si declara JSX: icono por fila, sección `custom`, extensión local). `defineEntity<…>` fuera de esa ruta rompe el test de contrato.
- **Estático a nivel de módulo** (PF-3): la entidad y sus `views` se crean una vez, nunca dentro de un componente.
- **Accesor:** una clave de `T` cuyo tipo es compatible con el valor del kind, o una función `(row) => valor`. Una clave inexistente o de tipo incompatible no compila (TY-1/TY-2).
- **Ids de campo:** unión literal inferida. `columns`, `primary`, `defaultSort`, `footer.sum`, `title`, `subtitle`, `meta`, `trailing`, las secciones del cuerpo, `.without()` y `context` de `defineEditable` solo aceptan esos ids (TY-3). TC-012 no puede repetirse.
- **`label`:** etiqueta del tipo `EntityLabel` (unión de las claves de `ENTITY_REGISTRY`, R8): una etiqueta no registrada no compila. La identidad (nombre, icono, URL canónica, drawer) se queda en el registro; la presentación (`cardConfig`, `workflow`, `partnerField`; `viewPolicy` ya no existe, ADR-0210) se muda a la definición conforme migra cada entidad.
- **Colecciones embebidas sin ficha propia** (p. ej. líneas de documento, que no están en el registro): en lugar de `label` se declara `title` (la identidad es una unión discriminada `label` | `title`: una de las dos, nunca ambas) (nombre accesible, p. ej. "Líneas"). Sin `label` no hay acción por defecto (solo `onOpen` explícito) ni icono del registro.
- **Jerarquía (`tree`):** `tree: { children: (row) => hijos | null | undefined, defaultExpanded?: boolean }` (por defecto todo abierto). La tabla sangra los hijos bajo su padre, con el botón de plegar en la **primera columna** y "Expandir/Contraer todo" en su cabecera; el botón no abre la fila. Con paginación en cliente cada página lleva ramas completas; `groupBy` no aplica (la búsqueda de una pantalla en árbol no debe ofrecer agrupación); en cards las filas visibles se muestran planas. El pie (`footer.sum`) suma solo las raíces (los padres ya traen el total de sus hijos); marcar un padre selecciona solo esa fila; `total` cuenta todas las filas; sin `aria-rowindex`/`aria-rowcount` (no es una secuencia plana). Los hijos son del mismo tipo de fila (para tipos distintos, una unión discriminada). Ejemplo: `features/accounting/entity-view/account.entity.ts` (ADR-0087, enmienda 2026-10-18).
- **Sin escapes opacos:** no hay `computed`. Lo específico es un kind de la feature (§3) o una sección `custom` de card (§6.3). `as any`, `as unknown as` y `: any` están prohibidos en entidades (test de contrato, con una deuda permitida hasta R5).

## 5. Estado de colección — `useEntityCollection(entity, source, options?)`

| `source` (`CollectionSource<T>`) | Tipo | Notas |
|---|---|---|
| `rows` | `readonly T[] \| undefined` | **obligatorio**; viene de un hook de feature (invariante #5) |
| `isLoading` / `isRefetching` | `boolean` | carga inicial / refetch con datos visibles |
| `error` | `Error \| null` | el error de la consulta, no un booleano: de él sale el mensaje (sin conexión, sin permiso, no encontrado, servidor) y si se ofrece "Reintentar". Activa el estado de error **si no hay filas** (con filas en caché se siguen mostrando) ([ADR-0251](../10-architecture/adr/0251-las-colecciones-reciben-el-error.md)) |
| `rowCount` | `number` | total del servidor; **obligatorio** con paginación en servidor (conteo de resultados de la barra) |
| `refetch` | `() => void` | habilita "Reintentar" en el estado de error |
| `isFiltered` | `boolean` | cambia el copy del vacío ("Ningún resultado para el filtro") |

| `options` | Valores |
|---|---|
| `pagination` | `{ mode: "client", pageSize? }` (defecto, 20) · `{ mode: "more", step? }` («Mostrar más», solo cliente, `step` 10; ADR-0137) · `{ mode: "server", state, onChange }` · `{ mode: "none" }` |
| `sorting` | `{ mode: "local" }` (defecto con paginación cliente o sin paginar: ordena las filas cargadas con la clave semántica del kind) · `{ mode: "server", state: SortSpec \| null, onChange }` · `{ mode: "query", state: SortSpec[], onChange, fields }`: ordena las filas cargadas por varias claves controladas. Es el modo cliente de `useCollectionQuery` ([component-collection-toolbar.md](./component-collection-toolbar.md) §4); solo `fields` son ordenables. Con paginación en servidor y sin `sorting`, **ninguna cabecera se puede ordenar** |
| `defaultSort` | `"id"` o `"-id"` (ids tipados; solo en orden local) |
| `groupBy` | id de campo o `null`. Sin `serverGroups`, agrupa las filas cargadas por el texto formateado del campo |
| `serverGroups` | `useServerGroups(…).groups`: grupos de todo el resultado (`groups/`, ADR-0158 §7) con su conteo, subtotales y filas paginadas por grupo. Reemplaza la agrupación de las filas cargadas |
| `selection` | `{ state: RowSelectionState, onChange }` (ADR-0159): selección controlada por la pantalla, con claves = `rowId`. Con paginación en servidor no se limpia al cambiar de página; lo decide la pantalla. Sin la opción, la selección es interna y se limpia en cada página del servidor. `picker: { label(row), single?, disabled?(row) }` (ADR-0264) es para **elegir** filas, no para actuar en lote: sin «seleccionar todo», la fila completa elige (no abre), cada control lleva el nombre de `label` y `single` usa radios. Solo en la tabla |
| `rowTone` | `(row) => "attention" \| "muted" \| "section" \| "total" \| null` (ADR-0159): tinte semántico de la fila en la tabla (`attention` = sugerencia, `muted` = fuera del flujo, `section` = encabezado que totaliza sus hijos, `total` = fila de cierre de un reporte). No acepta clases |
| `openable` | `(row) => boolean` (ADR-0159, enmienda): filas que abren; las demás no tienen cursor, botón primario ni clic. Sin él, todas abren si la colección abre |
| `dnd` | `{ drag?: (row) => { id, data, disabled? } \| null, drop?: (row) => { id, data } \| null }` (ADR-0159): cada `<tr>` se conecta a `useDraggable` / `useDroppable` de `@dnd-kit/core`. La pantalla pone el `DndContext` y resuelve `onDragEnd` con `data`. Solo en la tabla |

PF-1: documentos, movimientos, contabilidad y crédito paginan **en servidor**. La paginación en cliente se admite solo en maestros pequeños (< ~1 000 filas).

**Orden en servidor** (Puerta D lote 2). Una lista paginada en servidor **también ordena en servidor**: si ordenara solo la página visible, mentiría.
- El campo declara su clave del backend con `orderBy` (por ejemplo `f.quantity(…, { orderBy: "annotated_current_stock" })`). En modo servidor, solo los campos con `orderBy` se pueden ordenar.
- La página guarda el `SortSpec` y lo traduce con `orderingParam(entity, spec)` (`"-stock"` → `"-annotated_current_stock,-id"`, con desempate estable por `id`) para el hook de la feature.
- El viewset expone `filters.OrderingFilter` con `ordering_fields` como lista blanca, y documenta el parámetro en `api-contracts.md`.
- Sin `ordering` se conserva el orden del servidor, y ninguna cabecera afirma un orden.
- Si la página tiene datos renderizados en servidor (`initialData`), solo valen para la consulta por defecto: TanStack Query usaría `initialData` para cualquier clave nueva y nunca haría la petición.

**Página por forma de consulta:** `useServerPage(shape, initial)` devuelve `[page, setPage]` y vuelve a `initial` cuando cambia la forma (filtros, orden, agrupación).

**Agrupación** (ADR-0158 §7, [component-collection-toolbar.md §7.1](./component-collection-toolbar.md#71-get-listagroupsgroup_bycampofiltrosordering)).
- **Lista paginada en servidor:** el campo declara `groupKey` y la lista expone `groups/` (`GroupedListMixin`). `useCollectionQuery().groupKey` lo entrega; la página llama al hook de grupos de la feature (`useServerGroups`), desactiva la lista (`enabled: groupKey === null`) y pasa `serverGroups`. Los grupos cubren todo el resultado: conteos y subtotales correctos, los 3 primeros abiertos y «Mostrar más» por grupo.
- **Valor derivado** (sin columna en la base, p. ej. un estado compuesto): también declara `groupKey`. El backend lo calcula en SQL con `GroupField(…, expression=…, labels=…)` y la lista lo filtra con la misma expresión (ej. origen del asiento, cliente de la OT). `compileQuery` rechaza un campo de `groupBy` sin `groupKey` en modo servidor, igual que un `sort` sin `orderBy`.
- **Lista que carga todas las filas** (`useCollectionQuery(…, { sorting: "client" })`): agrupa en el navegador con `groupItems`. Si aun así `rowCount` supera lo cargado, `Collection.View` muestra el aviso de truncado.
- **Datos en cliente** (`sorting: "client"`): se agrupan las filas cargadas, que son todas.

## 6. Superficies

Todo componente del núcleo tiene **≤ 12 props** (test de contrato). Lo que no cabe se **compone** (slots, hijos, superficie propia de la feature), nunca se añade como prop.

### 6.1 `Collection.Root` / `Toolbar` / `View` / `Table` / `Grid`

| Componente | Props |
|---|---|
| `Collection.Root` | `collection`, `children`, `actions?: (row, surface: "table" \| "card") => ReactNode`, `onOpen?: (row) => void`, `selection?: "none" \| "bulk" \| "panel"`, `selectedId?`, `defaultView?`, `view?` + `onViewChange?` (vista controlada), `query?` (`useCollectionQuery(entity)`: la barra de comandos se arma desde ella), `analytics?` (`useCollectionAnalytics`: pestaña y alcance del modal controlados), `label?` |
| `Collection.Toolbar` | Arma la barra de colección ([component-collection-toolbar.md](./component-collection-toolbar.md), ADR-0158) desde la `query` del `Root`: vistas (las superficies que su `Collection.View` renderiza: tabla, y tarjetas si recibe `card`; ADR-0210), búsqueda, filtros, orden, agrupación, visualización y, en la fila superior de utilidades, analítica, exportación y acciones extra. Props: `leading?` (control que abre la barra, antes del buscador, p. ej. un conmutador de vistas de una superficie de trabajo; deja la barra en una fila; solo con `query`, ADR-0219), `action?` (única acción tras el separador; en pantallas angostas baja bajo la búsqueda en vez de taparla — lote 2c), `extraActions?` (`{ id, icon, label, onClick?/href?, disabled? }[]`, ghost iconos en la fila superior), `views?` (añade las superficies que dibuja la página, p. ej. `kanban`), `exportFilters?` |
| `Collection.View` | `table?`, `card?`, `emptyTitle?`, `emptyDescription?`, `emptyAction?` (p. ej. crear), `onResetFilters?` ("Limpiar filtros" en el vacío filtrado), más `variant?`, `frame?`, `empty?`, `pager?`, `maxHeight?` (§6.1a): elige la superficie activa |
| `Collection.Table` / `Collection.Grid` | la superficie concreta, para pantallas con una sola vista. Con `groupBy` pintan un `<tbody>` por grupo con su cabecera `th scope="rowgroup"` (tabla) o una sección con encabezado (cards) |
| `Collection.BulkBar` | `actions?: BulkAction<T>[]` y/o `choice?: { label, options, onChoose(items, value) }` (ADR-0159: un selector en el dock que aplica un valor a las filas elegidas y limpia la selección). Barra `SelectionDock`; aparece con la selección (`selection="bulk"`) |
| `Collection.Analytics` | `children`: el contenido de la feature (p. ej. `AnalyticsPanelContent`). Se monta en `AnalyticsModal`, que se abre con el botón de la barra (`?analytics=<pestaña>`), hereda el alcance filtrado y acepta drill-down; la tabla sigue debajo (ADR-0158 §5.7; ya no existe el modo `analytics`) ([component-collection-toolbar.md §5.7](./component-collection-toolbar.md#57-analítica-en-modal-e2)) |

#### 6.1a Variante embebida (ADR-0137)

`Collection.View` / `Table` / `Grid` aceptan `variant?: "default" | "embedded"`. **Por defecto es `embedded` dentro de `BaseModal` / `Drawer`** (contexto `EmbeddedSurfaceProvider` de `components/shared`) y `default` fuera.

| Prop | Valores | `default` | `embedded` |
|---|---|---|---|
| `frame` | `card` \| `none` | `card` (`rounded-md border`) | `none` (también en el mensaje de error/vacío) |
| `empty` | `message` \| `columns` | `message` (`EmptyState`) | `columns`: solo la cabecera, con `caption` `sr-only` «Sin registros» |
| `pager` | `pages` \| `more` | `pages` (`DataTablePagination`) | `more` si la paginación es cliente: «Mostrar más (N restantes)» |
| `maxHeight` | `number \| string` | sin tope (rellena el host) | tope de altura; la superficie se ajusta a las filas, hace scroll interno y mantiene la cabecera fija |

Reglas:
- `empty="columns"` aplica solo al **vacío real** de la vista tabla. Error, vacío filtrado (`isFiltered`), vacío con `emptyAction` y la vista de cards conservan el mensaje.
- «Mostrar más» es solo cliente (`pagination: { mode: "more" }` o cliente por defecto en superficie embebida). Con paginación en servidor se mantiene el paginador. El contador no se reinicia al cambiar las filas.
- **Cabecera fija sin fondo:** en la variante embebida el `<thead>` sticky no pinta `bg-background` (las filas que hacen scroll pasan por detrás del texto). Con `variant="default"` conserva el fondo.
- **Conteo en `Section`:** `Collection.Root` publica su total (`total`, el del servidor si lo hay) al ámbito de conteo más cercano. `Section` es un ámbito; para una `Section.Header` suelta que es hermana de la colección se envuelve ambas en `<Section.Scope>`. Una `Section.Header` sin `count` muestra «N registro(s)»; un `count` explícito gana. Un ámbito, una colección. Contrato de `Section` en [component-section.md](component-section.md).
- Wizards y vistas con varios bloques que necesiten el marco fijan `variant="default"`. No se usan selectores CSS sobre el DOM interno de `Collection` para cambiar el marco.

**Ancho de columnas (sin scroll horizontal):** un kind declara `shrink: true` si su valor puede encogerse con elipsis (`text`, `contact`; el renderer trunca y deja el texto completo en `title`). En la tabla, esas columnas encogen (`max-w-0`) y las demás se ajustan a su contenido (`w-px`, `nowrap`). La columna principal conserva un mínimo (`min-w-28`), así encogen antes las otras. Solo hay scroll horizontal si las columnas fijas no caben.

**Acciones de fila por superficie:** `actions={xActions.forCollection(ctx)}` (`createEntityActions`). Si la entidad tiene drawer, la vista usa `useRecordActions(xActions, ctx, label).forCollection` para que la fila y el ⋮ compartan la definición y el permiso (ADR-0171). Cada `StructuredAction` declara su `surface` (`"row" | "drawer" | "both"`; la navegación es `"row"` por defecto). En la tabla, si hay una sola acción visible se muestra `ActionSingle`; si hay varias, el menú kebab (lo mismo que `.auto()`). En la card se usa `.render`. La barra de `BulkBar` es el `SelectionDock` compartido (`components/shared/ActionDock.tsx`).

### 6.2 `TableLayout`

`columns` (orden explícito) · `primary?` (columna que abre la fila; por defecto la primera) · `defaultSort?` · `footer?: { sum? }`. `.without(...ids)` produce variantes (líneas de OV con OT, líneas de OC sin ella).

### 6.2a Superficie `cardFooter`
`Surface` incluye `cardFooter`: el monto anclado de la card (`footer`). Es `card` a escala de importe: los kinds opt-in (`money` y `productPrice` ya lo hacen) renderizan el valor grande (`text-lg font-semibold`; el precio de producto añade la unidad pequeña) y el resto lo trata como `card`. En cards, `tags` mantiene el ancho de cada chip y sigue la alineación (en tabla se centra cada chip como siempre).

### 6.2b `hubStatus` en cards
En las superficies `table` y `card` el kind `hubStatus` muestra solo los anillos del hub de procesamiento, sin el chip de `caption` (en cards el estado se lee en el riel). La etiqueta de `caption` queda como texto `sr-only` para lectores de pantalla, y `caption` sigue siendo obligatoria porque alimenta orden y exportación. Las facturas y notas de venta/compra exponen `hub` en su `trailing`.

### 6.3 `CardLayout` (slots, sin inferencia)

> `media.placement: "top"` (opt-in, [ADR-0093](../10-architecture/adr/0093-choice-card-and-media-top-cards.md)) dibuja una franja de media sobre el título —anatomía de `ProductCard`— con `badge(row)` como chip en la esquina. Por defecto (`inline`) la tarjeta no cambia. Úsalo en catálogo con foto o icono de identidad (productos, categorías, almacenes, BOM, medios de pago, bancos, cuentas, terminales). **Plantilla catálogo** (la activa `placement: "top"`): franja de 80px con la foto o el avatar centrados (sin ellos, una fila compacta con el icono, [ADR-0236](../10-architecture/adr/0236-pulido-por-pantalla-tarjetas-formularios-foco.md)); `badge(row)` y `footnote(row)` forman un grupo arriba a la izquierda, **siempre apilados en una columna** (nunca en la misma fila) con una separación mínima de 4px, por encima del icono/foto. Grilla de 4 o 5 columnas según el ancho de la propia grilla (container queries), checkbox de lote en la esquina superior derecha de la franja, y las acciones de la entidad (kebab) abajo a la derecha en el pie, en lugar del chevron. Los contactos usan la franja con `Blobatar` y los roles como badges separados; en directorios de personas el avatar es identidad, no una miniatura de 80px.

> **Contrato de catálogo para entidades no-producto (piloto 2026-10-22).** La franja es identidad, no escaparate. La card cuenta **identidad + estado por excepción + una métrica de decisión**; no copia campos comerciales de producto (precio, stock, variantes). Reglas:
> - **Inactivo, no "Activo":** `muted(row)` + badge `Archivado/Archivada/Inactiva`; el estado activo no se muestra por defecto. El estado de negocio (ej. OT atrasada) va en `highlights` o en el badge, no en `trailing` (bajo 28rem `trailing` se pliega a `meta`).
> - **Máximo 2 pares `meta`.** El resto es identidad (`title`, `subtitle`, `code`, media) o el pie.
> - **Pie de decisión:** dinero, fecha, conteo o un `fallback` corto. Si no hay valor, el pie se compacta (`EntityCard.Foot compact`) y conserva solo el kebab; no se inventa un "—".
> - **Sin controles interactivos dentro de la card** (AX-4): los botones de edición van al drawer o al kebab. Los valores de un atributo se muestran como chips de solo lectura en la card; el alta/baja queda en la tabla o el drawer. Los números sensibles se enmascaran en la feature: una tarjeta de crédito muestra solo el nombre y los últimos 4 dígitos del PAN.
> - **Piloto:** Orden de trabajo (folio, cliente, etapa, cantidad, entrega), Cuenta de tesorería (tipo, entidad externa, saldo), Contacto (roles, crédito bloqueado, RUT), BOM (versión, componentes, costo), Categoría (conteo de productos activos), Bodega (productos con stock + unidades), Atributo (tipo, valores, conteo), Medio de pago (categoría, cuenta, uso), Banco (cuentas), Cuenta corriente (saldo, disponible), Tarjeta de crédito (nombre, PAN enmascarado, cupo, disponible), Terminal POS (código, ubicación, dispositivo, métodos), Proveedor de terminal (contacto, cuenta de recaudación) y Socio (participación, capital suscrito, patrimonio). Grupo no usa catálogo: usa la variante documento compacta con el icono de identidad en el riel izquierdo.

`title` (1 campo; enlace a la ficha **extendido sobre toda la card**: el botón del título lleva `data-card-open` y cubre la tarjeta con `after:absolute after:inset-0`; acciones, checkbox y enlaces de `meta` quedan por encima como hermanos, sin contenedores interactivos anidados, AX-4) · `code?` (identificador en mono sobre el título: folio, SKU) · `subtitle?` (unidos con " · ") · `meta?` (pares etiqueta/valor bajo la cabecera) · `trailing?` (estado o KPI a la derecha; en cards de menos de 28rem se pliega a los pares de `meta`) · `highlights?` (línea de estado sin etiqueta bajo el título: valores con icono/texto como la salud del stock o un aviso; los que no dicen nada —texto vacío o "—"— se omiten) · `muted?(row)` (la card se ve archivada: atenuada y con imágenes en gris) · `footer?: { value, visible?(row), fallback?: { caption, value(row) } }` (monto anclado abajo con caption = etiqueta del campo y chevron, como `ProductCard`; `visible` oculta el monto en filas sin importe —p. ej. un producto que no se vende— y `fallback` pone en su lugar un caption + texto corto, como `Canal · Solo compra`; no repetir ese campo en `trailing`. En catálogo sin valor el pie se compacta y solo conserva el kebab) · `rail?: { status(row), icon?, side?: "left" | "right" }` (riel de estado: contiene el icono de la entidad —el de `media` o el del registro, o `rail.icon`— y su tinte es el estado según la tabla de `StatusBadge`; la fila del título deja de llevar su propio icono; decorativo, el estado sigue visible en el badge/hub. `side` por defecto `left`, la plantilla documento; `right` queda para variantes decorativas que lo pidan explícitamente) · `media?` (`icon`, `iconFor(row)`, `tone` (`CardTone` o función por fila), `image(row)`, `avatar`, `placement?: "inline" | "top"`, `badge?(row)` (un chip, o una lista de chips apilados por separado —por ejemplo los roles de un contacto), `footnote?(row)` + `footnoteIcon` (chip secundario, apilado debajo de los badges arriba a la izquierda)) · `body?`:

| Sección | Para |
|---|---|
| `{ kind: "workflow", total, pending?, date?, lines? }` | documentos (líneas / total / pendiente) |
| `{ kind: "metrics", fields }` | KPIs de la fila |
| `{ kind: "progress", field }` | avance |
| `{ kind: "custom", component }` | visual de dominio, **tipado** (`ComponentType<{ row: T }>`) y dentro de la feature |

`CardTone`: `"default" | "primary" | "info" | "success" | "warning" | "destructive" | "muted"`.

### 6.4 `EditableCollection` + `defineEditable`

Cubre los patrones P1 (cantidad a procesar por línea) y P2 (reparto contra un tope) de wizards y modales.

- **Definición** (`defineEditable(entity, spec)`, en `core/define-editable.ts`): `rowKey`, `context` (ids de campo de solo lectura), `trailing?` (los que van después de los inputs), `inputs` (`kind: "quantity" | "money" | "text" | "choice" | "date"`, `header`, `label(row)` (nombre accesible), `min?`, `max?(row)`, `step?(row)`, `initial?(row)`, `unit?(row)`, `check?(row, value)`, `readOnly?` (numéricos y texto: muestra el valor sin campo), `initialText?(row)`, `placeholder?`, `wide?` (solo texto: su columna toma el ancho libre), `required?`, `options?(row)`, `validation?`), `eligible?(row)`, `processed?`, `rowStatus?(row, values)`, `footer.sum?`, `bulk?: ["fillToMax", "clear"]`, `bulkLabels?`, `select?`, `frame?: "card" | "none"` (`none`: sin borde ni esquinas, como una `Collection` embebida; por defecto `card`).
- **Fila extendida:** `EditableCollection` acepta `detail={{ open: Set<string>, render: (row) => ReactNode }}`; la pantalla controla qué filas se abren (ADR-0087, enmienda 2026-12-25).
- **Celdas de texto, opción y fecha** (enmienda 2026-11-26 a ADR-0087): guardan un string en `textValues`, no cuentan para «al menos una cantidad» y se alinean a la izquierda.
  - `choice`: elige entre `options(row)` (`{ value, label }`). Con una sola opción se muestra como texto. Las opciones asíncronas viajan en la fila: la pantalla enriquece sus filas desde un hook de la feature, p. ej. `useAllowedUoMsByProduct`, y mientras no hay opciones no se valida la pertenencia.
  - `date`: fecha ISO `yyyy-MM-dd` con `PeriodValidationDateInput` (`validation`: `"tax"`, `"accounting"` o `"both"`).
  - El esquema valida `required` («Elige una opción» / «Ingresa una fecha»), la pertenencia a las opciones y el formato de fecha. Los errores quedan bajo `textValues` y `editableErrorsFromForm` los lee.
  - `processed`: los inputs que procesan la fila (la cantidad, no su costo unitario). Cuentan para "al menos una", para el tope "sin pendiente" y para las ayudas masivas: "Limpiar" no borra el costo. Por defecto, todos.
  - `check`: regla de dominio de la celda además del tope (p. ej. "Stock insuficiente (3 disponibles)"). Corre dentro del schema de zod, así que el resolver sigue siendo la única validación.
  - `rowStatus`: estado de la fila derivado de lo ingresado (Completo, Parcial, Excede pendiente). Se pinta con `StatusBadge` en una columna "Estado".
  - Una definición que se usa en otra feature se declara junto a su entidad y se lee al llamarla (schema, render), nunca a nivel de módulo: así no lee una entidad que un ciclo de imports todavía está evaluando (lote 3a).
- **Props del componente:** `definition`, `rows`, `value`, `onChange`, `errors?`, `label`, `disabled?`, `rowActions?(row)` (columna final sin título, p. ej. quitar una línea), `addAction?: { label, onClick, disabled? }` (franja «Agregar …» al pie de la tabla, mismo estilo que `FormLineItemsTable`) `emptyText?` (fila única sin líneas, default «Sin líneas») y `numpad?`. Con `numpad`, en modo táctil (`useTouchMode`, POS) las celdas numéricas no se escriben: un toque abre `NumpadModal` con el tope y «Máximo». Fuera de modo táctil se escribe como siempre (enmienda 2026-11-26 a ADR-0087). Filas que el usuario agrega o quita viven en el formulario del llamador hasta guardar (ej. `usePayrollDraft`).
- **Formulario:** react-hook-form + `zodResolver(editableSchema(def, rows))` (invariante #9). El resolver es la **única** validación. Los errores llegan con `editableErrorsFromForm(form.formState.errors.<campo>, value)`.
- **Foco:** `form.handleSubmit(onValid, () => focusFirstEditableError())` lleva el foco a la primera celda inválida (AX-6). La primera columna queda fija al desplazar en horizontal.
- **Prohibido:** `min`/`max` nativos en el `<input>`. La validación del navegador bloquea el submit antes de que corra el resolver. El tope se muestra como pista "Máx. N".
- Una fila con tope 0 o no elegible queda deshabilitada y con su motivo. El pie agrupa los totales por unidad o moneda y excluye las celdas inválidas.

### 6.5 `CollectionModes` y `EntityViewProvider`

- **`CollectionModes`** (`modes`, `value`, `onChange`, `label`): pantallas que cambian de entidad (órdenes ↔ notas). Cada modo monta su propio `Collection.Root` con su propia entidad: así no hace falta ningún cast (TY-5, TC-018).
- **`EntityViewProvider`** (`opener: { open(label, id, row), labelOf(label) }`): montado **una vez** por `GlobalModalProvider` (vía `components/providers/EntityViewBridge.tsx`) alrededor de la página **y** del host de drawers, de modo que las colecciones dentro de un drawer también abren sus filas. El contexto vive en `components/providers/EntityOpenerContext.tsx`, que solo depende de React; así se evita el ciclo con `@/components/shared` y el barrel no entra en el bundle raíz. `@/components/entity-view` lo reexporta. Conecta la acción por defecto con `openEntity` y el registro de drawers (ADR-0028/0086), y el nombre accesible con `titlePlural` del registro. Sin provider y sin `onOpen`, la celda principal no se muestra como enlace.
- **`useCollectionViewMode(label, defaultView?)`** → `{ view, onViewChange }` para `Collection.Root`. Da paridad con el sistema actual: el mismo parámetro `?view=` (`list` ↔ `table`, `card` ↔ `card`) y la misma preferencia guardada que `useViewMode`. Los filtros, el orden, la agrupación y la vista predefinida viven en la URL vía `useCollectionQuery`; la selección, en `?selected=` vía `selectedId`.

## 7. Reglas de resolución (deterministas)

Para un campo `def`, una fila `row` y una superficie `s`:

1. `value = typeof accessor === "function" ? accessor(row) : row[accessor]`.
2. `options` = cada opción evaluada contra `row` si es una función, o tomada tal cual si es constante.
3. `spec = getValueKind(def.kind)`. Si el kind no está registrado, se lanza un error. No hay renderer de respaldo.
4. **Texto** = `spec.format(value, options)`. Es el mismo texto para el subtítulo, el nombre accesible, la exportación y, si no hay `sortValue`, el orden.
5. **Orden** = `spec.sortValue?.(value, options) ?? texto`. Los nulos van siempre al final.
6. **Alineación** = `def.align ?? spec.align ?? "start"`. Cabecera y celda comparten la misma alineación.
7. **Render** = `<spec.render value options surface={s} align label={def.label} />`. Un valor ausente se pinta como `EMPTY` ("—") en tono secundario, igual en todos los kinds.
8. **Cabecera** = `def.header ?? def.label`. **Ordenable** = `def.sortable ?? true`.
9. **Pie** (`footer.sum`): se suman los valores numéricos **agrupados por las opciones resueltas** (unidad, moneda). Nunca se suman unidades distintas ("600 Hoja · 5 Millar").
10. **Celda principal** = `layout.primary ?? columns[0]`. Es un botón o enlace real que abre la fila (`onOpen` o, si no hay, `opener.open` cuando la entidad tiene `label`). Dentro va `spec.inline` si el kind lo declara; si no, el texto formateado. Su altura es la natural: la tabla lleva `data-density="compact"`, que con puntero fino exime a sus botones de la regla Fitts. Con puntero táctil se mantienen los 40 px (GOVERNANCE #17).

No existe inferencia por rol, por regex de nombre de clave ni por capacidad de zona: lo que no se declara no se muestra.

## 8. Estados y accesibilidad

**Precedencia de estados:** `loading` → `ready` (hay filas) → `error` → `empty`. Un refresco en segundo plano que falla con datos en caché **no** tapa la lista: el estado de error solo aparece sin filas (paridad con `DataTableView`; enmienda de ADR-0087, 2026-10-18). `isRefetching` no cambia el estado: mantiene los datos visibles con `aria-busy`.

**Paginación en cliente:** la página no se reinicia sola cuando llega un array de filas nuevo (`autoResetPageIndex: false`, como el `DataTable` antiguo); si un filtro acorta la lista, se muestra la última página existente. Así una vista puede filtrar en el render sin entrar en bucle.

| Estado | Comportamiento |
|---|---|
| loading | skeleton por columna con la altura real de la fila (sin salto de layout); en cards, skeleton de card |
| error | dentro del marco, con copy operativo y "Reintentar" si hay `refetch` |
| empty | `EmptyState`; copy distinto si `isFiltered`. En superficie embebida (§6.1a), solo las columnas |
| ready | la superficie elegida |

**Accesibilidad por construcción:**

- **AX-1:** una única `<table>` con `<th scope="col">` y cabecera fija.
- **AX-2:** `aria-sort` en la columna ordenada; iconos con `aria-hidden`.
- **AX-3:** la acción por defecto es un botón o enlace real. El clic en la fila es un atajo, no la única vía.
- **AX-4:** sin interactivos anidados en cards; el checkbox de selección es el de `EntityCard` con `selectionLabel` ("Seleccionar {título}").
- **AX-5:** `aria-busy` durante la carga y el refetch.
- **AX-6:** inputs editables con nombre derivado de la fila, `aria-invalid` y `aria-describedby` (error, pista o motivo).
- **AX-7:** `progress` expone `role="progressbar"`, y el estado nunca se comunica solo por color.
- `role="table"` (no `grid`) también en densidad compact.

## 9. Guardas mecánicas

| Guarda | Qué impide | Dónde |
|---|---|---|
| `entity-view/no-legacy-presentation` | Que el código construido con entity-view importe `createEntityFields`, `AutoEntityCard`, `DataTable`, `DataTableView` o las factories de card | `frontend/eslint-rules/entity-view-guards.mjs` |
| `entity-view/no-adhoc-format` | `Intl.*` y `toLocale*String` en código de entity-view fuera de `core/formatters.ts` | ídem |
| `entity-view/no-adhoc-table` | `<table>` o `@/components/ui/table` en código de entity-view fuera del núcleo | ídem |
| `entity-view/no-deep-import` | Importar `@/components/entity-view/<ruta>` fuera del sistema (invariante #6). Las stories pueden usar `…/stories/*` | ídem |
| Patrón `@/features/*/entity-view/*` | Importar la extensión de otra feature sin pasar por su barrel | `eslint.config.mjs`, bloques de importación entre features |
| Techo de 12 props | Monolito por props | `lib/__tests__/entity-view.contract.test.ts` |
| `CORE_KINDS` | Kinds del núcleo añadidos sin evidencia de gobierno | ídem |
| Ubicación de entidades y prohibición de casts | `defineEntity` fuera de `features/*/entity-view/*.entity.ts(x)`; `as any` y `as unknown as` | ídem |
| Congelación del sistema antiguo | Que crezcan `DataTableProps` (57), `DataTableViewProps` (12), `AutoEntityCardProps` (22) o `FieldType` (15) | ídem |
| Ratchet de tablas ad hoc | Tablas crudas nuevas en `features/` o `app/` (23 archivos en la lista, que solo puede encoger) | ídem |
| Ratchet de consumidores antiguos | Un archivo nuevo que use `createEntityFields`, `toColumns()`, `AutoEntityCard`, `DataTable` o `DataTableView`; o una entrada de `LEGACY_CONSUMERS` que ya migró | ídem + `lib/__tests__/entity-view.legacy-consumers.ts` |
| Tests de tipos | 16 configuraciones inválidas rechazadas en compilación | `components/entity-view/__tests__/define-entity.types.test.ts` |

"Código construido con entity-view" = un archivo bajo `components/entity-view/` o `features/*/entity-view/`, o que importa `@/components/entity-view`.

## 10. Coexistencia con el sistema antiguo

- **Retirado:** `DataTable` (con `DataTableToolbar`, `FacetedFilter` y `DataTableColumnToggle`) se borró en la etapa 5 de ADR-0158, cuando `EXEMPT_CONSUMERS` quedó vacío (ADR-0159).
- **Retirado también:** `createEntityFields`/`*Fields.ts`/`toColumns()`, `AutoEntityCard`, `renderCard`/`renderCustomView`, `DataTableColumnHeader` y las fábricas de columnas (`createActionsColumn`, `create*Column`; `createEntityActions` conserva `forCollection`, `render` y `defaultAction`) se borraron el 2026-11-26 al quedar sin consumidores. Los ratchets `LEGACY_CONSUMERS` / `EXEMPT_CONSUMERS` se retiraron con ellos. No admiten props, `FieldType` ni consumidores nuevos. Siguen rigiéndose por [component-fields.md](./component-fields.md) y [component-datatable-views.md](./component-datatable-views.md) mientras tengan consumidores.
- **Se heredan sin cambios:** los tokens de densidad `--table-*`, la cabecera canónica, el hover único y los bordes, sombras y radios (`component-datatable-views.md` §10); `StatusBadge` como único renderer de estado; `ROW_ACTIONS` para las acciones de fila y de card (`component-row-actions.md`); y `EntityCard` como shell visual.
- **Migración:** por oleadas (Fase 7 replanificada, `docs/50-audit/Tablascards/07-migration-matrix.md` §6) con la receta de §10.2. No hay adaptador en tiempo de ejecución: `fromLegacyFields()` se descartó (2026-10-18) porque perdía el tipado de los ids. El ratchet `LEGACY_CONSUMERS` (§9) solo puede encoger, y el sistema antiguo se retira cuando queda vacío (precedente: ADR-0072).

### 10.1 Capacidades aún no disponibles en entity-view

Mientras falte una capacidad, la pantalla que la necesita **se queda en el sistema antiguo sin ampliarlo**, o la capacidad se añade **aquí** dentro de un lote de la Fase 7.

| Capacidad | Estado | Lote |
|---|---|---|
| Paridad de URL con el sistema actual: `?view=` (`useCollectionViewMode`), filtros de `UnifiedSearchBar` (nuqs) y `?selected=` (ADR-0020) | **hecho** | lote 1 |
| Orden y página en la URL (hoy son estado local también en el sistema antiguo) | mejora opcional (`06-spec.md` §5.3) | — |
| Agrupación, panel de analítica, acciones masivas, orden en servidor | **hecho** | lote 2a |
| Filas jerárquicas (árbol plegable) | **hecho** | oleada A3 |
| Foco del hub: con `selection="panel"` y `selectedId`, las cards no seleccionadas se atenúan | **hecho** | lote 2b |
| Filas expandibles, kanban/timeline | especificado como composición (`06-spec.md` §6.6) | por demanda |
| Exportación real | el hook existe; falta el endpoint (Pd-backend) | — |
| `label` tipado (R8), contexto y registro con un único puente cada uno (R7), provider en el shell | **hecho** | lote 1 |

### 10.2 Receta de migración (una pantalla del sistema antiguo → entity-view)

Se migra **con el comportamiento de hoy** (paridad). Las mejoras se registran y se hacen aparte.

**1. Campos: `*Fields.ts` → `features/<feature>/entity-view/<entidad>.entity.ts`.** Se reescribe a mano; las claves pasan a ser accesores tipados.

| `type` antiguo | Builder | Notas |
|---|---|---|
| `text` / `secondary` | `f.text` (`tone: "secondary"`) | |
| `code` | `f.code` | |
| `date` / `dateTime` | `f.date` (`time: true`) | |
| `currency` | `f.money` | `currency` por fila si hacía falta |
| `currencyFlow` | `f.flow` | `direction` como opción por fila |
| `number` / `numericFlow` | `f.number` / `f.quantity` | `suffix`/`unit` → `uom` |
| `status` (+ `getLabel`) | `f.status((r) => ({ status, label }))` | siempre `StatusBadge` |
| `contact` (+ `getDisplay`) | `f.contact((r) => ({ id, name }))` | |
| `chip` / `chip-category` | `f.tags` (`domain`) | |
| `sourceDest`, referencia a documento | `docRef(f, …)` de `@/features/documents` | |
| `computed` | kind existente con accesor, o kind de la feature (§3) | nunca JSX en la definición |
| `placement` / `fieldRole` / `meta.title` | `views()`: `title`/`subtitle`/`trailing` de la card; `columns` en el orden de hoy | |
| `tableOptions.enableSorting: false` | `sortable: false` | |
| columna en línea de la vista | un campo más de la entidad | |

**2. Pantalla.** Dos patrones de referencia; se copia el que corresponda:

| Patrón | Referencia | Piezas |
|---|---|---|
| Maestro con datos en cliente | `features/inventory/components/UoMClientView.tsx` | `useEntityCollection(entity, { rows, isLoading, error, refetch, isFiltered })` · `Collection.Root selection="bulk" onOpen actions={xActions.forCollection(ctx)}` · `useCollectionQuery(entity, { sorting: "client" })` · `<Collection.Root query>` + `Collection.Toolbar action` · `Collection.View table card empty*` · `Collection.BulkBar` |
| Documento con servidor | `features/purchasing/components/PurchaseOrdersView.tsx` | lo anterior + `useCollectionQuery(entity)` (búsqueda, filtros, `ordering`, `groupBy` y vistas desde `entity.query`), `useServerPage([params, groupBy])`, `<Collection.Root query>`, `selection="panel"` con `openEntity` + `useActiveEntityId`, agrupación en servidor (`usePurchaseOrderGroups` → `serverGroups`) y conteos (`facets/`) |
| Informe con parámetros en la URL | `features/finance/components/BudgetVarianceReport.tsx` | `entity.query` con `search: false` y filtros del endpoint (`budget`, `month`, `year`; `filterOptions` desde los presupuestos) · `useCollectionQuery(entity, { filterOptions })` · `<Collection.Root query>` + `<Collection.Toolbar exportFilters>` (la toolbar vive en `BudgetVarianceTable.tsx`, no en la vista) · el hook del informe recibe los parámetros efectivos y los incluye en su query key · `entity.export.useExport` genera el archivo desde la caché |

Reglas de la pantalla:

- **Selección:** la columna `select` a mano, `renderCard` y `AutoEntityCard` desaparecen; las da `selection`.
- **Informes:** los parámetros del endpoint son estado de la URL vía `useCollectionQuery`; nunca `useState` local. Los valores por defecto (por ejemplo, mes/año del servidor) se derivan en render y, si deben quedar visibles en la URL, se escriben desde `useEffect`. La query key del hook de datos incluye esos parámetros.
- **Error con filtro en cliente:** si la vista filtra las filas antes de pasarlas (`filterFn`, filtros locales), pasa `error: isError && datos.length === 0` con los datos **sin filtrar**: con datos en caché, un refresco fallido más un filtro sin coincidencias debe leerse "sin resultados", no "error".
- **Agrupación:** los campos agrupables se listan en `query.groupBy` de la entidad. Con paginación en servidor, cada uno declara `groupKey` y la pantalla pasa `serverGroups` (§5, Agrupación); los mapas `X_GROUPS` por pantalla ya no se usan.
- **Analítica:**
  - el armado vive en `components/<entidad>AnalyticsScreen.ts`, sin JSX: `buildXAnalyticsScreen(data, ui): AnalyticsPanelContentProps`;
  - las consultas se piden solo con la analítica abierta (`enabled: view === "analytics"`; desde la etapa 2 de ADR-0158, `enabled: analyticsOpen`);
  - se monta en `Collection.Analytics`.
- **Extensiones:** un kind usado por una sola entidad vive en su `.entity.tsx` (p. ej. `productPrice`). Uno usado desde otras features exporta un builder sin imports en tiempo de ejecución como primera exportación del barrel de la feature (p. ej. `docRef`).
- **Un archivo no puede mezclar ambos sistemas.** El eslint `entity-view/no-legacy-presentation` (`eslint-rules/entity-view-guards.mjs`) prohíbe que un archivo importe `@/components/entity-view` y a la vez `DataTableView`/`AutoEntityCard`/`<DataTable>`/`createEntityFields`/`toColumns()` — aunque la parte legacy esté deliberadamente diferida a otra oleada (p. ej. una celda editable que espera a la oleada E). Si la pantalla mezcla una lista ya migrable con una pieza que no, se separa en dos archivos: el padre (entity-view) y un componente propio para la pieza legacy (que entra a `LEGACY_CONSUMERS`), comunicados por props simples (id/open/onOpenChange), nunca por estado compartido a través de un contexto o barrel que obligue a importar ambos sistemas en el mismo archivo.
- **Drawers, modales y confirmaciones** de la pantalla no cambian.

**3. Cierre.** Se borra el `*Fields.ts` (si no le quedan consumidores), se quita la pantalla de `LEGACY_CONSUMERS` (y de `ADHOC_TABLE_ALLOWLIST` si estaba), y se reporta `bash frontend/scripts/entity-view-progress.sh`.

**Tabla escrita a mano (`ADHOC_TABLE_ALLOWLIST`).** Una pantalla escribe una tabla a mano cuando arma su propio `<table>`, o el `<Table>` / `<TableHeader>` de `ui/table`. Las filas sueltas (`TableRow` / `TableCell`) dentro de `FormLineItemsTable` no cuentan: ese es el marco autorizado para las líneas editables de un documento. La lista solo admite excepciones justificadas, como la vista previa de un extracto importado, cuyas columnas vienen del archivo.

---

## 11. Cobertura del kit de anatomía (Ajuste 3 / ADR-0096)

La migración de `EntityCard` a `CardSurface` (ADR-0095, Fase 2d) trajo la anatomía unificada a **todas las vistas Collection**.

### Rutas que adoptan el kit actual

| Ruta | Archivos | Estado |
|---|---|---|
| **Canónica** (`entity-view/Collection.tsx` → `EntityCard`) | **102 archivos** renderizan `<Collection>` (22 vistas Collection + drawers + modales) | ✅ Kit completo (`CardSurface layout="stacked"` + `cardAnatomy` + `selectableCardClass`) |
| **Directos tesorería** (`EntityCard.ListItem`) | 3 (`BankCenterDashboard`, `BankRecentActivity`, `BankUpcomingMaturities`) | 🟡 Fuera del kit — usan `card-base` a mano |

### Fuera del kit (fuera de alcance declarado)

53 archivos usan `components/ui/card` directo (`Card variant="default"|"flat"|"transparent"`). Principales:

| Archivo | `<Card>` count | Notas |
|---|---|---|
| `UnifiedAccountsView` | 115 | Dashboard contable |
| `ProfileView` | 25 | `accent-visible` legacy |
| `StatementDetailPanel` | 20 | Conciliación bancaria |
| `TaxDeclarationsClientView` | 15 | Impuestos |
| `SalesSettingsView` | 14 | Ajustes |
| `WorkflowSettings` | 13 | Workflow |
| `Metric` | 10 | Métricas |
| `TaskInbox` | — | `Card variant="flat"` (excepción declarada ADR-0095) |

**Conclusión**: la **totalidad de las vistas Collection de entity-view** (102 pantallas) adoptan el kit actual. Los 3 usos directos de tesorería y los 53 archivos con `Card` directo quedan fuera por diseño (legacy o excepciones declaradas).

## 12. Recetas de presentación por tipo de entidad (ADR-0206)

La entidad declara los campos una vez (§4) y el layout por superficie. Estas cuatro recetas dicen **qué columnas van, en qué orden y qué se apila**, para que una tabla nueva parta de una estructura con jerarquía y no de una columna por campo. No son un generador: cada entidad las aplica a mano con sus datos. Antes de aplicar una, el contrato de datos (`test_entity_serializer_contract.py`) debe estar limpio para esa entidad.

### 12.1 Reglas comunes

1. **Una identidad por fila.** La columna principal (`primary`) lleva el nombre o folio. Lo que lo califica va debajo con `f.stack` (§2), no en columnas propias.
2. **Se apila lo de la misma naturaleza.** Título y cliente, nombre y categoría, email y teléfono. **Nunca** se apila un identificador con formato propio (folio, código, SKU como columna principal): va en su columna `f.code`.
3. **Montos, fechas y estados tienen columna propia.** Se comparan entre filas, así que no se apilan. El monto va a la derecha y los estados a la izquierda del monto.
4. **No se repite un dato.** Si el folio dice `BOL-`, no hay columna de tipo; si el título trae el folio de la OV, se quita (la columna OV ya lo muestra).
5. **Estado por excepción.** Una columna cuyo valor es el mismo en casi todas las filas ("Activo") no va en la tabla. El archivado se marca atenuando la fila: la pantalla pasa `rowTone: (r) => (r.is_active ? null : "muted")` a `useEntityCollection`, y el filtro «Archivado» sigue disponible. Quitar la columna sin añadir `rowTone` oculta qué filas están archivadas.
6. **Ancho para quien manda.** La columna principal recibe el ancho sobrante; el resto, el justo. Un nombre no se trunca mientras un SKU ocupa ancho completo.
7. **Entre 4 y 7 columnas.** Más de siete es señal de que sobra una columna o de que falta un stack. Costo del stack: la fila pasa de ~45 px a ~59 px; no se usa en tablas largas de datos numéricos.

### 12.2 Documento (facturas, órdenes, despachos, recepciones, notas)

| | |
|---|---|
| **Tabla** | `folio` (`f.code`, principal) · `date` · contraparte (`f.contact`) · estado (`status` / `hubStatus`) · `total` (`f.money`) |
| **Stack** | Solo si hay un calificador útil de la contraparte (p. ej. condición de pago) |
| **Card** | `rail` = estado · `title` = folio · `subtitle` = contraparte y fecha · `trailing` = estado/hub · `footer` = total |
| **Ejemplo** | `salesInvoiceEntity` (el tipo DTE se oculta: lo dice el prefijo del folio) |

### 12.3 Maestro (contactos, productos, cuentas, bodegas, categorías)

| | |
|---|---|
| **Tabla** | identidad (`f.stack`, principal: nombre + calificador) · identificación (`f.stack` RUT + código) o código · dato de decisión (stock, saldo, roles) · estado **solo si hay archivados** |
| **Stack** | Nombre arriba; debajo categoría, tipo o ubicación. Contacto: email arriba, teléfono debajo |
| **Card** | `media` = identidad (avatar o icono) · `title` = nombre · `subtitle` = calificador · `meta` ≤ 2 pares · `muted` + badge para archivados · pie = métrica de decisión (§6.3) |
| **Ejemplos** | `contactEntity` (7 → 5 columnas), `productEntity` (7 → 5) |

### 12.4 Línea de detalle (líneas de documento, de devolución, de BOM)

| | |
|---|---|
| **Tabla** | producto · `quantity` · `unitPrice` · estado de cumplimiento (entregado/facturado) · `subtotal` (`f.money`, a la derecha) |
| **Producto** | Se mantiene como `docRef` (enlace a la ficha). **No se apila**: `f.stack` renderiza texto y perdería el enlace. El código del producto no se añade como columna salvo que la línea lo necesite. |
| **Card** | Rara vez: las líneas se muestran como tabla de solo lectura dentro de la ficha |
| **Ejemplo** | `orderLineEntity` (`orderLineViews`); sin footer, los totales viven en `DocumentTotalsSummary` |

Hallazgos de la verificación en pantalla (OV-34 en el dev server): el nombre del producto ("Impresión B/N") se parte en dos líneas porque su columna queda angosta frente a las de cantidad, entregado y facturado; el ancho de columnas de las tablas de solo lectura de las fichas está pendiente de revisar.

### 12.5 Movimiento (tesorería, contabilidad, stock)

| | |
|---|---|
| **Tabla** | folio (`f.code`, principal) · tipo · `date` · método · cuentas (origen → destino) · `amount` (`f.flow`, con signo, a la derecha) |
| **Stack** | No hace falta: las cuentas ya son un valor propio y el método es un dato corto que se compara entre filas. Se apila solo un concepto largo bajo la descripción. |
| **Card** | `rail` = dirección (entrada, salida, traspaso) · `title` = folio · `subtitle` = método y fecha · `trailing` = monto · `meta` = cuentas |
| **Ejemplo** | `treasuryMovementEntity`: ya cumple la receta; no requirió cambios. |

### 12.6 Cómo migrar una entidad a su receta

1. Elegir la receta (12.2–12.5) y abrir la entidad actual con una captura de la pantalla en el dev server.
2. Confirmar que cada campo que la tabla leerá llega en la lista (el contrato de datos de la entidad no debe tener entradas `KNOWN`).
3. Crear los campos `f.stack` que falten **sin borrar los campos originales**: siguen alimentando filtros, agrupación, búsqueda y cards.
4. Cambiar `table.columns` y, si la entidad tiene card, `card` según la receta.
5. Verificar en el dev server con refresco forzado (Ctrl+Shift+R), en tabla y en card, y guardar la captura nueva junto a la anterior.
6. `npm run type-check`, `npm run lint` y los tests de la feature.

**Estado:** las recetas de maestro y documento se probaron en tabla (OT, contactos, productos, documentos). La card de contactos y la de OT se verificaron en pantalla: las cards no usan `stack`, siguen declarándose con `title`/`subtitle`/`meta`, y por eso hay que cuidar que la tabla y la card muestren el mismo título (en OT se compartió con `jobTitle`).

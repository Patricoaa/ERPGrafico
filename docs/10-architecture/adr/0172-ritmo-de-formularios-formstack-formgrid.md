---
id: 0172
title: Ritmo único de formularios — escala de espaciado, FormStack y FormGrid (4 columnas en drawers y modales, 12 en páginas), margen del cuerpo del drawer y prueba de contrato por arquetipo
status: Accepted
date: 2026-12-02
author: core-team
---

# 0172 — Ritmo único de formularios: `FormStack`, `FormGrid` y prueba de contrato por arquetipo

**Enmienda:** [form-layout-architecture.md](../../20-contracts/form-layout-architecture.md) (§1 grillas, §4 espaciado y §5 componentes, que aún nombra `FormSection` y `FormSplitLayout`, ya retirados) y [component-entity-drawer.md](../../20-contracts/component-entity-drawer.md) (§1 margen del cuerpo; nueva sección de prueba de contrato). **Relacionado:** ADR-0136 (`Section`), ADR-0170 (marco `EntityDrawer`), ADR-0087 (entity-view). **Diseño de apoyo:** artefacto «Arquetipos de Drawer» (2026-12-02).

## Contexto

Tras el ADR-0170 todos los drawers del registro usan el marco, pero la prueba `entity-drawers.frame.contract.test.ts` solo exige que aparezca la etiqueta `EntityDrawer`, `DocumentSheet` o `DocumentDrawerShell`. No mira el cuerpo. El barrido del 2026-12-02 (54 drawers, lectura de código) encontró dos fuentes de drift:

**1. Arquetipo y cuerpo.** `TreasuryAccountDrawer` es `master` sin pestañas; `BOMDrawer` monta un `DrawerLayout` propio dentro del marco; `CashMovementDrawer`, `StockMoveDrawer` y `TerminalBatchDrawer` son `document` con una sola grilla de contexto aunque los genera el sistema; `AbsenceDrawer` y `EmployeeMovementDrawer` son `catalog` con pestañas.

**2. Margen y espaciado.**

- `DrawerFrame` fuerza `p-0` y `EntityDrawer` envuelve el cuerpo en `DrawerLayout` con `p-6`. Aun así `TreasuryAccountDrawer`, `PosTerminalDrawer` y `BOMDrawer` añaden otro `p-6` (48 px en total), y `ContactDrawer` y `AccountDrawer` lo añaden solo en creación, de modo que el formulario cambia de margen al guardar. `LoanViewDrawer` usa `p-4`. Seis pestañas de colección piden `noPadding`.
- Entre campos conviven `space-y-6` (Attribute, Category, Warehouse, UoM, UoMCategory) y `space-y-4` (Bank, Device, PaymentMethod, PayrollConcept, Provider); los `master` usan 3, 4, 6, 8 y hasta 12. Entre secciones y en las grillas pasa lo mismo (`gap-2`, `gap-3`, `gap-4`, `gap-6`, `gap-8`; `grid-cols-2`, 3 y 4).
- Lo único uniforme es lo que decide un componente: `Labeled*` (`space-y-1`) y `Section` (`pb-1` en el encabezado, `py-2.5` en las filas).

El contrato `form-layout-architecture.md` ya pide `gap-4` entre campos y `space-y-6` entre secciones, pero ningún componente lo impone y el código no lo cumple. El problema no es de los drawers: 100 de los 128 archivos que usan `Labeled*` están en modales, wizards, formularios sueltos y páginas.

## Decisión

### 1. Escala única

| Capa | Valor | Quién lo decide |
|---|---|---|
| Etiqueta → control | 4 px | `Labeled*` (ya existe) |
| Entre campos | **16 px** | `FormStack` / `FormGrid` |
| Entre secciones | **32 px** | `FormStack level="sections"` |
| Margen del cuerpo de un drawer | **24 px (`p-6`)** | El marco (`EntityDrawer`) |

Los valores son **roles de `globals.css`**, igual que `--control-h-*` (ADR-0142), y se expresan sobre la unidad `--u` para que la densidad los escale:

```css
--form-gap-field:   calc(var(--u) * 4);   /* 16px */
--form-gap-section: calc(var(--u) * 8);   /* 32px */
--drawer-body-pad:  calc(var(--u) * 6);   /* 24px */
```

`FormStack`, `FormGrid` y el marco consumen esos roles. Ningún drawer escribe `space-y-*` ni `gap-*` con un número: cambiar la escala es cambiar `globals.css`, y la prueba compara roles, no valores.

**Escala y puntero.** Las cifras de la tabla valen a `k = 1`. Como los roles se definen sobre `--u`, siguen el dial de ADR-0142 (`--k = max(densidad, puntero)`): con puntero táctil (`data-input="touch"`, o tablet de 64rem o más), `k` vale 1,125 y los 16, 32 y 24 px pasan a ~18, ~36 y ~27 px. La prueba compara roles, nunca píxeles. Los controles (`Labeled*`, `h-control-lg`) conservan su piso táctil de 48 px (`--hit-role-min`); la escala nueva no lo toca.

El **gap de 16 px es el de reposo**. Un error o una ayuda en línea (`LabeledInput` los pinta bajo el control) pertenecen al campo, no a la escala: al aparecer empujan los campos de abajo. Si en la fase 1 se comprueba que ese salto molesta, el campo reserva la altura de una línea, sin tocar la escala.

### 2. `FormStack`

Apila verticalmente campos o secciones con el ritmo de la escala.

```tsx
<FormStack level="sections">          // 32 px entre hijos
  <Section title="General">
    <FormGrid>…</FormGrid>
  </Section>
  <Section title="Contabilidad">…</Section>
</FormStack>

<FormStack>…campos…</FormStack>        // level="fields" por defecto: 16 px
```

Se exporta desde `@/components/shared`. No acepta `className` de espaciado.

`Section.Header` con `spaced` (`pt-4`) se retira dentro de un `FormStack`: sumaría 16 px a los 32 px de la escala. `Category` es el único que lo usa hoy.

### 3. `FormGrid`

Grilla de campos con ancho declarado por campo, no por `grid-cols-*` suelto.

```tsx
<FormGrid>                             // columns={4}: drawers, modales, wizards
  <FormGrid.Item span={3}><LabeledInput … /></FormGrid.Item>
  <FormGrid.Item span={1}><LabeledInput … /></FormGrid.Item>
  <FormGrid.Item span="full"><LabeledInput … /></FormGrid.Item>
</FormGrid>

<FormGrid columns={12}>                // páginas completas
  <FormGrid.Item span={4}>…</FormGrid.Item>
</FormGrid>
```

- **`columns={4}`** (por defecto): drawers, modales, wizards y sidebars. `span` ∈ `1 | 2 | 3 | 4 | "full"`. Los anchos estándar por tipo de dato de `form-layout-architecture.md` §2 se conservan.
- **`columns={12}`**: páginas y vistas de pantalla completa (por ejemplo `CompanySettingsView`). `span` ∈ `1…12 | "full"`. Es el contrato de 12 columnas que el documento actual describe sin componente.
- **Gap único de 16 px en ambos.** El contrato previo pedía `gap-6` para 12 columnas; se unifica por decisión del 2026-12-02 para que un formulario no cambie de ritmo entre un modal y una página.
- **Responsive por contenedor, no por viewport.** `FormGrid` es un `@container`. Un drawer es estrecho aunque la pantalla sea ancha: el drawer `simple` sin registro mide ~362 px útiles a 1366 px de viewport, y cuatro columnas con 16 px de gap dan ~78 px por columna (~61 px en `micro`). Los umbrales se expresan con container queries (`@md:`, `@2xl:`, como ya hace `Collection`):
  - `columns={4}`: 1 columna bajo `@xs`, 2 columnas bajo `@md`, 4 desde `@md`.
  - `columns={12}`: 4 columnas bajo `@3xl`, 12 desde `@3xl`.
  - Los umbrales exactos se fijan en la fase 1 con el ancho real de los drawers `micro` a `master`, con y sin riel.
- **Correspondencia de `span` al colapsar:** de 12 a 4 columnas, `span' = ceil(span / 3)`; de 4 a 2, `span' = ceil(span / 2)`; a 1 columna, todo es ancho completo. Así «Precio y cantidad» (`span={1}`) nunca queda más estrecho que una columna usable.
- **Sin `order`:** `FormGrid.Item` no reordena. El orden del DOM es el de lectura y el de tabulación.
- **`min-w-0` en cada `Item`:** una etiqueta o un valor largo se corta dentro de su celda y no empuja la grilla.
- **`FormGrid.Item` sin `span` es `"full"`.** Solo los campos que deben ser más estrechos declaran el ancho.
- `span` es un tipo unión: un valor fuera de rango no compila.
- **Fuera de la grilla:** tablas de líneas (`FormLineItemsTable`), colecciones y listas de solo lectura (`DocumentFieldGrid`, `Section.Row`) no son campos de formulario y no pasan por `FormGrid`. `DocumentFieldGrid` adopta los mismos valores de la escala en una fase posterior.

### 4. Margen del cuerpo de un drawer

El marco es la única fuente. Ningún cuerpo ni pestaña añade `p-*`, `px-*` ni `py-*` en su elemento raíz, y no existen `noPadding`, `flush` ni `contentClassName` con padding. Las colecciones llevan el mismo margen que el resto (decisión del 2026-12-02). `DrawerLayout` no se anida.

El pie (`FormFooter`) es fijo, así que el área de trabajo declara `scroll-padding-bottom` igual a la altura del pie: un campo enfocado cerca del final no queda tapado por el pie. Se comprueba en la fase 1.

### 5. Prueba de contrato por arquetipo

Una prueba nueva, `entity-drawers.body.contract.test.ts`, analiza el código fuente de cada entrada de `ENTITY_DRAWERS` y comprueba, según su arquetipo, la forma del cuerpo definida en el artefacto de apoyo: pestañas (`master` ≥ 2, ≤ 5 visibles), ausencia de pestañas en `catalog`, `Section.Row variant="stat"` en `record`, contexto más secciones en `document`, ausencia de `form` en `record` y `document`. Comprueba también las reglas transversales de margen y espaciado: sin padding en la raíz del cuerpo, sin `noPadding`, sin `DrawerLayout` anidado, y solo valores de la escala en `space-y-*`, `gap-*` y `grid-cols-*` dentro de cuerpos de drawer.

Cada entrada de la prueba declara además su `origin` (`user` o `system`). Un `document` con `origin: "system"` falla: lo generado por el sistema es `record`.

**Mensajes accionables.** Cada fallo nombra el archivo y la línea, la regla y la corrección. Por ejemplo: `TreasuryAccountDrawer.tsx:435: el cuerpo añade p-6 y el marco ya lo pone (--drawer-body-pad); quita la clase`. Un fallo que solo diga «contrato incumplido» no es aceptable.

**Ratchet.** Los incumplimientos de hoy quedan en una lista con su motivo. La lista solo puede encogerse: un drawer nuevo o migrado debe cumplir, y quitar una entrada es un cambio de una línea. Es el mismo mecanismo que el ratchet de `<Drawer>` del ADR-0170.

**Segunda prueba, para el resto de superficies.** `form-surfaces.contract.test.ts` recorre todo archivo que use `Labeled*` o `<form>` fuera del registro de drawers (modales, wizards, páginas, paneles y formularios sueltos) y comprueba que no tenga `space-y-*`, `gap-*` ni `grid-cols-*` con valores propios en el contenedor del formulario. Usa el mismo mecanismo: lista congelada con motivo que solo puede encogerse, y mensajes accionables. **La fase 4 termina cuando esa lista queda vacía.**

El resultado de las reglas obligatorias, recomendadas y descartadas está en el artefacto de apoyo (marcado por el equipo el 2026-12-02) y se copia en `component-entity-drawer.md` §«Prueba de contrato» al aceptar este ADR.

## Alternativas consideradas

| Alternativa | Descartada porque |
|---|---|
| Solo la prueba, sin componentes | Una prueba sobre clases Tailwind sueltas obliga a mantener la lista de valores permitidos por regex y deja a cada drawer escribir su ritmo a mano. El componente hace imposible el error en vez de detectarlo. |
| Solo en drawers (`DrawerFormStack`) | 100 de 128 archivos con `Labeled*` están fuera de los drawers. Un formulario movido de modal a drawer cambiaría de ritmo. |
| Solo `FormStack`, sin `FormGrid` | El drift de grillas (`grid-cols-2/3/4`, `gap-2…8`) es tan grande como el de apilado. |
| Prueba de render por drawer (vitest + DOM) | Necesita mocks de hooks por drawer, es lenta y frágil. El análisis estático alcanza para estas reglas; el render queda para casos concretos. |
| Dejar `gap-6` en 12 columnas | Reintroduce dos ritmos según la superficie. |
| Fase 4 como ratchet sin cierre | Deja ~108 archivos con el ritmo anterior de forma indefinida y mantiene dos escalas en el producto. Decisión del 2026-12-02: la fase 4 es obligatoria y termina con la lista vacía. |

## Consecuencias

- **Código nuevo** en `components/shared`: `FormStack`, `FormGrid`, `FormGrid.Item`, con `loading`/`empty`/`error` no aplicable (son contenedores) y pruebas unitarias del colapso responsive.
- **Prueba nueva** `entity-drawers.body.contract.test.ts` con su lista de excepciones.
- **Migración por fases, cada una un PR**:
  0. Este ADR, la prueba con ratchet y la actualización de `form-layout-architecture.md` (se retiran `FormSection` y `FormSplitLayout`).
  1. Los roles de `globals.css`, `FormStack` y `FormGrid` más sus pruebas (colapso por contenedor y correspondencia de `span`), y la medición de umbrales y del foco bajo el pie.
  2. Drawers de `catalog` y `record`, y los seis formularios de operación (`Transfer`, `PaymentForm`, `LoanDisburse`, `LoanRegister`, `CreatePayroll`, `CardPendingCharge`).
  3. Drawers de `master` y `document`, incluida la reclasificación de `CashMovement`, `StockMove` y `TerminalBatch` a `record`, y el cuerpo de `TreasuryAccount`, `BOM` y `FiscalMatch`.
  4. **Resto de superficies, obligatoria** (decisión del 2026-12-02): al cierre de la fase 3 quedan 88 archivos y 431 entradas en `form-surfaces.baseline.json` (la cifra inicial de 108 archivos y unas 960 ocurrencias era una estimación previa a la clasificación por superficie). Se migra por lotes, cada uno un PR contra `master` y un issue propio:
     - 4a. Modales: 24 archivos, 90 entradas (#449).
     - 4b. Wizards y sus pasos (`steps/`, `Step*`): 26 archivos, 108 entradas (#450).
     - 4c. Páginas y vistas de configuración (`columns={12}`): 11 archivos, 56 entradas (#451).
     - 4c-bis. `UnifiedAccountsView`, en su propio PR: 1 archivo, 86 entradas (#452).
     - 4d. Paneles, formularios sueltos y componentes compartidos: 25 archivos, 89 entradas (#453). El 2026-12-04 se eliminaron, en vez de migrarse, 5 de ellos que la app no usaba (23 entradas): `WorkOrderBasicInfo`, `WorkOrderBasicStep`, `BOMManager`, `StageActivityPanel` y `PaymentForm`.
     - Residuo de drawers: 2 entradas `gap-1` de `BOMDrawer` y 2 de cuerpo (`JournalEntryDrawer`, `PaymentFormDrawer`), en #448.
     Cierre: ambas listas de contrato (`form-surfaces` y `entity-drawers.body`) quedan vacías.
- **Riesgo:** los formularios que mezclan tablas de líneas o `gap` pequeño dentro de un campo (`ProductDrawer`, `BOMDrawer`) necesitan una vía documentada fuera de la grilla; si no, vuelven a escapar con clases sueltas. Se resuelve en la fase 1 con ejemplos en `form-layout-architecture.md`.
- **Costo:** estimado al redactar: ~163 archivos y ~1150 ocurrencias, 13 a 18 PR. Medido al cierre de la fase 3: las fases 0 a 3 retiraron 25 archivos y 89 entradas de `form-surfaces` (113/520 → 88/431) y dejaron `entity-drawers.body` en 2 entradas; la fase 4 son 5 issues (#449–#453) con 88 archivos que viven con el ritmo actual hasta migrarse, y la prueba solo impide que crezcan.
- **No cambia:** `Section`, `Labeled*` y `DocumentFieldGrid` conservan su API.
- **Fuera de alcance:** las pantallas táctiles del POS (`Cart`, flujo de cobro, `SessionControl`, `Numpad`, selector de operador y esqueletos) no usan `Labeled*` ni `<form>`: son layouts propios, con unas 140 ocurrencias que no entran en la cuenta de la fase 4. El POS incrustado (`pos.session`) sigue siendo la excepción del ADR-0170. Si una pantalla del POS adopta `Labeled*`, usa `FormStack` y `FormGrid` bajo el mismo dial.

## Decisiones de 2026-12-02

- **Máximo de pestañas:** «≤ 5 pestañas visibles» es **recomendada**, no obligatoria. La prueba de contrato no la exige (`ContactDrawer` y `ProductDrawer` declaran 6).
- **Registros del sistema:** `CashMovement`, `StockMove` y `TerminalBatch` pasan a `record` (los genera el sistema; hoy fallan `document-origin`). La migración va en la fase 3 del issue #441.
- **`ledger`:** una lista filtrada de otra entidad dentro de un drawer. `Collection` es obligatoria y no hay `form`. `MetricStrip` es obligatorio solo si el libro muestra totales monetarios o agregados (Libro Mayor: Debe / Haber / Saldo); un libro sin totales, como los pagos de remuneraciones o la cuenta corriente de crédito, no lo lleva.

## Fase 1 (2026-12-02)

Entregada: roles en `globals.css`, `FormStack`, `FormGrid` y sus pruebas. Decisiones: (1) umbrales = los de contenedor de Tailwind (`@xs`, `@md`, `@3xl`), calculados con `form-widths.ts`, sin medición en navegador; (2) el pie es hermano del área desplazable, así que `scroll-padding-bottom` no hace falta; (3) `FormGrid.Item` acepta `span` 1–12 en los tipos y trata en 4 columnas un valor mayor que 4 como ancho completo con aviso en desarrollo (no es un error de compilación); (4) `form-surfaces` pasa a exigir `FormStack` / `FormGrid`: su baseline sube de 80 archivos y 195 entradas a 113 y 520, porque ahora cuentan también los valores de la escala escritos a mano.

## Fase 3 (2026-12-02)

Entregada: `CashMovementDrawer`, `StockMoveDrawer` y `TerminalBatchDrawer` pasan de `DocumentSheet` a `EntityDrawer archetype="record"` (pestañas Detalle + Relaciones, salida documental y acciones intactas) y `DOCUMENT_ORIGIN` queda vacío. Los drawers `master` (Contact, Employee, User, BOM, TreasuryAccount, PosTerminal, Account) migran sus contenedores de campos a `FormStack` / `FormGrid` y pierden el `p-6` del cuerpo de creación. `JournalEntryDrawer` pasa a `catalog`: su borrador es un solo formulario sin pestañas.

Decisiones: (1) las grillas de 4 columnas con `col-span-N` pasan a `FormGrid.Item span={N}`; (2) las dos celdas `flex gap-1` de la tabla de líneas de `BOMDrawer` no son ritmo de formulario y siguen en el baseline; (3) `noPadding` y el `className` de pestaña se retiran en Contact, Partner, Employee, User (pestaña General), Product y Account (pestaña de movimientos); las pestañas de formulario de Employee, User y Product llevan `forceMount`; (4) `AbsenceDrawer` y `EmployeeMovementDrawer` pasan a `master` (Datos + Relaciones al editar); `BOMDrawer` y `TreasuryAccountDrawer` pasan a `catalog` (un solo formulario), y BOM pierde su `DrawerLayout` y su `fieldset`, porque el marco ya deshabilita el cuerpo en vista.

Pendientes de la fase 3, resueltos: (5) `DrawerLayoutTab.fill` (la pestaña llena el alto y su contenido hace scroll propio, con el margen del marco) sustituye al `className` de las pestañas Roles y Equipos de User y del libro mayor de Account; (6) `form.lockFields` bloquea todos los campos del cuerpo por un motivo propio del drawer (cuenta gestionada por el proveedor, sesión POS abierta) y sustituye al `fieldset` de TreasuryAccount y PosTerminal; (7) BOM, Bank, PaymentForm y CreatePayroll ganan su `Section.Header` (CreatePayroll tampoco tenía ritmo: ahora lleva `FormStack`); (8) `FiscalMatchDrawer` pasa a `catalog` (un borrador de cuadre en un cuerpo sin pestañas, con su formulario oculto para el pie); (9) `StatementDetailDrawer` se parte en dos secciones (Período y Pago) con filas `stat`; (10) `CheckDrawer` mueve girador, OV y notas a una sección «Origen».

Se retiraron el modo `inline` de `JournalEntryDrawer` y de `PaymentFormDrawer`/`PaymentDrawer` (código muerto: nadie lo pasaba) y el `fieldset` de JournalEntry (el marco ya deshabilita el cuerpo). Quedan en el baseline solo dos entradas, a propósito: `document-no-form` de `JournalEntryDrawer` (el archivo aloja la ficha documental y el borrador `catalog`; se resuelve al separarlos en dos archivos) y el `fieldset` de `PaymentFormDrawer` (el modo `view` no declara `form`; se resuelve al retirar ese modo, que solo usa un test).

## Cierre de los drawers (#448, 2026-12-02)

Entregado: (1) el borrador de `JournalEntryDrawer` (`EntityDrawer archetype="catalog"`) se extrae a `JournalEntryFormDrawer.tsx`, manteniendo en `JournalEntryDrawer.tsx` la ficha documental (`DocumentDrawerShell`) y el selector de entrada (`document` en `drawerClassification.ts`, mientras `JournalEntryFormDrawer.tsx` queda cubierto como `entity` por `collectFrameUsers`); (2) `PaymentFormDrawer` retira el modo `view` muerto (los pagos se ven en `PaymentSheet`), su llamada a `usePayment` y el `<fieldset>` propio — `form.pending` ya deshabilita el cuerpo vía `EntityDrawer`/`DrawerLayout` —, estrechando `mode` a `"create" | "edit"` y ajustando `OperationDrawers.test.tsx`; (3) `formContainers.ts` excluye los subárboles de `<TableCell>` y `<td>` (documentado en [form-layout-architecture.md](../../20-contracts/form-layout-architecture.md) §1), lo que retira las 2 entradas `gap-1` de `BOMDrawer` junto con las celdas de `AccountingLinesTable` (`4 × space-y-0`, #453) y `PurchaseOrderModal` (`1 × space-y-1`, #449). `entity-drawers.body.baseline.json` queda vacío (`{}`) y no quedan drawers en `form-surfaces.baseline.json`.

## Estado de los baselines

| Momento | `form-surfaces` (archivos / entradas) | `entity-drawers.body` (archivos / entradas) |
|---|---|---|
| Fase 0 (prueba con ratchet) | 80 / 195 | 27 / 76 |
| Fase 1 (cuentan también los valores de la escala) | 113 / 520 | 27 / 76 |
| Fase 2 (PR #446) | 95 / 465 | 21 / 64 |
| Fase 3 (PR #447) | 88 / 431 | 2 / 2 |
| Cierre drawers (#448) | 86 / 424 (0 drawers) | 0 / 0 |
| Fase 4a, modales (PR #460) | 62 / 335 | 0 / 0 |
| Fase 4b, wizards (PR #462) | 36 / 227 | 0 / 0 |
| Configuración en `Section.Row` (PR #463–#465, ADR-0174; incluye 4c-bis, #452) | 29 / 93 | 0 / 0 |
| Fase 4c, páginas y vistas (#451) | 24 / 85 | 0 / 0 |

Cerradas las fases 4a (#449), 4b (#450), 4c (#451) y 4c-bis (#452), los 24 archivos restantes corresponden a la fase 4d (#453). De los 11 archivos de la 4c, 6 quedaron resueltos al pasar las vistas de configuración a `Section.Row` (ADR-0174) y los 5 restantes migraron a `FormStack` / `FormGrid`. Un baseline solo puede encoger: una entrada nueva falla la prueba y una entrada que ya se cumple también (hay que regenerarlo con `FORM_SURFACES_BASELINE=1` / `ENTITY_DRAWER_BODY_BASELINE=1`).

## Pendiente

- Confirmar visualmente (navegador) los casos de doble padding antes de la fase 2: el barrido leyó código, no renderizó.
- Fijar los umbrales de container query midiendo el ancho útil real de cada tamaño de drawer, con y sin riel (fase 1). Las cifras de §3 son estimaciones a 1366 px de viewport.
- Repetir la medición de la fase 1 con `data-input="touch"` (`k = 1,125`): umbrales de container query y ancho de `span={1}` en los drawers estrechos.
- Fijar cómo se avanza la fase 4 entre lotes. Propuesta, a confirmar: un PR que toque un archivo de la lista congelada migra también su espaciado de formulario, además de los lotes dedicados.
- Comprobar si `LabeledInput` reserva altura para el error y si el salto de layout justifica reservarla (fase 1).

**Revisión de diseño (2026-12-02).** Evaluado con los criterios de `frontend-design-review` y `web-design-guidelines`: veredicto «necesita ajustes». Se incorporaron la respuesta por contenedor, los roles en `globals.css`, la correspondencia de `span`, el orden del DOM, `min-w-0`, el retiro de `spaced`, el salto por error en línea, el foco bajo el pie y los mensajes accionables.

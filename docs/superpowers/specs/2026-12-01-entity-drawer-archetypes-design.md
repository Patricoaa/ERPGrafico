# Diseño — Marco único y arquetipos para los drawers de entidades

- **Fecha:** 2026-12-01
- **Estado:** borrador para aprobación
- **Explicación visual:** artefacto «Arquetipos de drawers ERPGrafico» (https://claude.ai/artifact/5yxuNqsBBEn4CkMsNLcd53)
- **Relacionado:** ADR-0083 (ficha documental), ADR-0091 (`EditPolicy`), ADR-0111 (comentarios), ADR-0136 (`Section`), ADR-0143 (wizards sobre `DrawerLayout`), ADR-0152 (pestañas de registro), ADR-0169 (salida documental: marco, bloques y arquetipos)

## 1. Intención

La salida documental (ADR-0169) unificó los impresos con un **marco común**, un **catálogo cerrado de bloques** y **arquetipos** que combinan esos bloques. Este diseño hace lo mismo con los drawers de entidades. La estructura de un drawer (cabecera, modo vista o edición, pestañas, secciones, acciones, riel y pie) debe salir de **cuántos datos expone la entidad y de qué tipo son**, no de cómo la armó cada feature.

**Por qué:** hoy conviven sistemas no unificados, y un operador encuentra un drawer distinto en cada módulo. Censo de los ~70 drawers de `frontend/features` (2026-12-01):

| Armado actual | Cantidad | Ejemplos |
|---|---|---|
| `DocumentSheet` / `DocumentDrawerShell` (ADR-0083) | ~25 | OV/OC, factura, pago, asiento, cheque, liquidación |
| `Drawer` + `FormSplitLayout` | ~20 | UoM, bodega, grupo, cuenta de tesorería, proveedor |
| `Drawer` + `DrawerLayout` directo | ~12 | Contacto, empleado, usuario, producto, socio, caja POS |
| `Drawer` sin layout | ~10 | Línea de crédito, préstamo, conteo de inventario |

Problemas concretos:

- **El modo vista solo cambia el aspecto** (`Drawer.mode="view"`: fondo `bg-muted/30`, insignia «Vista» y el `fieldset disabled` de cada drawer). Desde la vista no se puede pasar a editar.
- **El modo de apertura no tiene criterio:** `lib/entity-drawers.tsx` abre grupo, diario bancario y pago en `view`, y el resto en `edit`.
- **Las acciones de la cabecera no siguen un patrón:** los documentos usan `DocumentActionsMenu` (⋮), Producto tiene un `DataCell.Action` suelto (análisis), Socio tiene su propio menú y la mayoría no tiene nada. Eliminar vive en el pie o no aparece.
- **Los títulos se escriben a mano:** `overrideTitle` produce «Ficha de Almacén #3», «Editar Almacén» o «Nuevo Almacén», aunque `useDrawerIdentity` ya los resuelve desde el registry.
- **El cuerpo se arma de varias formas:** `Section` (ADR-0136) convive con grillas de `div` hechas a mano, y las pestañas vienen de `DrawerLayout` o de un `TabBar` manual. `component-drawer.md` documenta una excepción (riel dentro de la 1.ª pestaña) para las fichas grandes.
- **`EditPolicy` no llega al frontend:** existe en `backend/core/edit_policy.py` y protege las escrituras, pero los serializers solo exponen `frozen_fields` (`FrozenFieldsField`) y, en algunos modelos, `pos_session_locked`. El frontend no sabe si un registro está bloqueado ni por qué, hasta que el PATCH falla con `DOCUMENT_LOCKED`.

## 2. Objetivos, no-objetivos y anti-objetivos

**Objetivos**

1. Un componente marco, `EntityDrawer`, dueño de la cabecera, el menú ⋮, el modo, el aviso de bloqueo, el área de trabajo deshabilitada, el riel y el pie.
2. Cinco arquetipos (`catalog`, `master`, `document`, `record`, `ledger`) como **combinaciones documentadas** de piezas del marco, no como componentes aparte.
3. El modo sale de **permiso + política** (decisión B): un registro existente abre editable, salvo que falte permiso o la `EditPolicy` lo bloquee, y en ese caso muestra el motivo.
4. Migrar todos los drawers de entidades de `entity-drawers.tsx` al marco, y una prueba de contrato que lo verifique.
5. `DocumentDrawerShell` se apoya en el marco, así que `DocumentSheet` y los documentos no cambian por fuera.

**No-objetivos**

- Los wizards (`GenericWizard`, `UnifiedNoteWizard`, `PurchaseCheckoutWizard`, `WorkOrderWizard`; ADR-0143).
- El modo incrustado del POS (`DocumentDrawerShell embedded`, ADR-0121).
- Los **formularios de operación**, que ejecutan una acción en vez de mostrar una entidad: `LoanDisburseDrawer`, `LoanRegisterDrawer`, `CreatePayrollDrawer`, `PaymentFormDrawer`, `TransferDrawer`, `AdvancedManufacturingDrawer`, `MobileStageDrawer`, `RcvImportDrawer`. Siguen en `Drawer` + `Section`, aunque deben respetar las reglas de cabecera (§4.1).
- La edición por sección (opción C de la conversación), descartada.
- Rediseñar el contenido de un Resumen. Cada ficha conserva lo que muestra hoy y solo cambia dónde lo monta.

**Anti-objetivos (sería un fracaso aunque funcione)**

- **Un marco con escapes**, del tipo `renderHeader`, `customFooter` o `bodyClassName` libre. Si un drawer no cabe en el marco, se discute un bloque nuevo, como se hizo con «Especificaciones» en ADR-0169.
- **Volver a la vista como modo elegido:** si un registro se ve en vista, siempre tiene que haber un motivo visible.
- **Perder densidad** (DESIGN.md: «Speed and data density»). El marco no agrega altura a la cabecera, y el aviso de bloqueo es una línea.
- Romper la navegación de pestañas de registro (ADR-0152) o `?open=label:id` (ADR-0168).

## 3. Enfoques considerados

| Enfoque | Qué es | Ventajas | Costo / riesgo |
|---|---|---|---|
| **A. Un marco y arquetipos como composiciones** *(elegido)* | `EntityDrawer` con zonas fijas; el cuerpo se compone con bloques del catálogo. `archetype` es un preset que fija lado, ancho, riel, pie y si se puede editar | Mismo patrón que ADR-0169; una sola API; los documentos migran por dentro; verificable con una prueba de contrato | Migrar ~45 drawers armados a mano |
| B. Cinco componentes cerrados | `CatalogDrawer`, `MasterDrawer`, `RecordDrawer`… configurados por props | Cada drawer queda casi como pura configuración | Rígido: Producto o Socio necesitarían escapes; cinco APIs que mantener |
| C. Solo contrato y lint | Reglas sobre las primitivas actuales | No crea componentes nuevos | Es la situación actual: los contratos existen y aun así cada drawer se armó distinto; el modo según política y el ⋮ igual necesitan código compartido |

El usuario eligió **A** el 2026-12-01.

## 4. Diseño

### 4.1 Marco común (todos los arquetipos)

```
┌ [icono] Título                               [estado] [⋮] [×] ┐  Cabecera
│         Subtítulo                                              │
├─ Solo lectura: <motivo> ───────────────────────────────────────┤  Aviso de bloqueo (solo en vista)
├─ Pestañas (si el arquetipo las usa) ───────────────────────────┤
│  Área de trabajo (bloques del cuerpo)       │ Riel             │
│                                             │ comentarios +    │
│                                             │ actividad        │
├─ Cancelar · Crear X / Guardar cambios ─────────────────────────┘  Pie (solo si se puede editar)
```

| Zona | Regla |
|---|---|
| **Cabecera** | El icono, el título y el subtítulo salen de `useDrawerIdentity(label, mode, record)`. El subtítulo es obligatorio. Para un registro nuevo se usa el título del registry («Nueva bodega»). `overrideTitle`/`overrideSubtitle` se permiten solo con un comentario que lo justifique (p. ej. el subtítulo en vivo de Categoría mientras se escribe el nombre). El estado va con `StatusBadge` (invariante 7) cuando la entidad tiene estado. Se retira la insignia «Vista»: la reemplaza el aviso de bloqueo. |
| **Menú ⋮** | `DocumentActionsMenu`, en el mismo botón circular que cerrar. Orden fijo: siguiente paso (primaria), acciones del registro, salida documental (`output`, ADR-0169) y, separadas al final, las destructivas (`destructive: true`). Las deshabilitadas siguen visibles, con su motivo. Sin acciones ni `output`, no se renderiza. Se acaban los íconos sueltos en `headerActions` y los botones Eliminar en el pie. |
| **Aviso de bloqueo** | Una línea con `Banner` (o la variante compacta que exista) con el motivo de §4.3. Solo aparece cuando el modo resuelto es `view`. |
| **Pestañas** | Underline de `DrawerLayout`, como máximo 5 y las vacías ocultas (regla de ADR-0083). Solo en los arquetipos que las usan. |
| **Área de trabajo** | En `view` sin campos editables (§4.3), el marco la envuelve en `<fieldset disabled>`, como hoy hace `DrawerLayout.contentDisabled`. Las pestañas, el riel y el ⋮ siguen activos. Se retiran los `fieldset` de cada formulario. Los campos de `frozen_fields` se siguen deshabilitando campo por campo dentro del formulario, en modo edición. |
| **Riel** | `EntitySidebar` (comentarios y actividad, ADR-0111) cuando `record?.id` existe, también en vista. Es colapsable y su clave de `localStorage` se deriva del label. No aparece al crear ni en `ledger`. Se acaba la excepción del «riel dentro de la 1.ª pestaña». |
| **Pie** | Solo si el modo es `create` o `edit` (o `view` con campos editables, §4.3) y el drawer pasa `form`: `FormFooter` con Cancelar y un submit que dice «Crear {entidad}» o «Guardar cambios». En `document` se mantiene la barra fija de acciones (`DocumentSheet.footer`). |
| **Superficie** | Las reglas de `component-drawer.md` §«Tratamiento de superficie» no cambian. Se elimina el fondo `bg-muted/30` del modo vista. |

### 4.2 Los cinco arquetipos

Árbol de decisión, de arriba abajo:

1. Documento transaccional con ciclo de vida → **document**
2. Creado por el sistema o por una importación, y nadie lo edita → **record**
3. Lista filtrada de otra entidad (libro, cuenta corriente) → **ledger**
4. Con datos derivados (saldos, KPI, historial) o más de 6 campos → **master**
5. Ninguno de los anteriores → **catalog**

| Arquetipo | Lado · ancho | Cuerpo | Riel | Pie | Editable |
|---|---|---|---|---|---|
| `catalog` | izquierda · `formDrawerWidth("micro"…"medium")`, según `size` | Una columna de `Section` / `Section.Header` + campos; sin pestañas | sí | form | según política |
| `master` | izquierda · `master` | `EntityDrawer.Tabs`: `summaryTab` (solo si hay datos derivados) · pestañas por tema · `relationsTab` | sí | form | según política |
| `document` | izquierda · `master` | `DocumentSheet` actual: ciclo de vida + Resumen + Relaciones | sí | barra de acciones | como hoy (ver abajo) |
| `record` | izquierda · `medium`–`complex` | `Section` + `Section.Row variant="stat"` agrupados por origen; `relationsTab` si la entidad tiene proveedor de relaciones | sí | no | nunca |
| `ledger` | abajo · `75vh` | `MetricStrip` + `Collection` de entity-view con barra de colección | no | no | nunca |

**Documentos (decisión del usuario, 2026-12-01):** el arquetipo `document` toma del marco solo la cabecera, el ⋮, el riel y los estados de carga y error. **No** usa el modo según la política ni el aviso de bloqueo: el estado (`StatusBadge`) y el ciclo de vida ya dicen si está contabilizado, y los documentos se editan en sus wizards, no en la ficha. La fase 7 no tiene cambios visibles.

### 4.3 Modo según la política

El marco resuelve el modo con `useEntityDrawerMode(label, record)`, que reemplaza a `useDrawerMode`:

| Condición, en orden | Modo | Motivo mostrado |
|---|---|---|
| Sin `record?.id` | `create` | — |
| El arquetipo es `record` o `ledger` | `view` | Sin aviso en `ledger`. En `record`, «Registro importado desde {origen}» o el texto que declare el drawer |
| Al usuario le falta `{app}.change_{model}` | `view` | «No tienes permiso para editar {entidad}» |
| `record.edit_lock.locked` | `view` | `record.edit_lock.reason` (texto del backend) |
| En otro caso | `edit` | — |

- El permiso se lee igual que en `resolveRegistryActions`: `user?.permissions`, con el codename de Django (`inventory.change_warehouse`). El codename sale de `ENTITY_REGISTRY` (label → app y modelo) o de un campo `changePermission` en la metadata cuando no coinciden.
- `lib/entity-drawers.tsx` deja de pasar `mode`. Solo distingue entre abrir un registro (`record`/`id`) y crear uno.
- El PATCH sigue validando en el servidor. Si la política cambió desde que se cargó el registro, el error `DOCUMENT_LOCKED` se muestra como hoy y el drawer vuelve a pedir el registro.

**Backend: `edit_lock`.** Un campo de solo lectura `EditLockField` en `core/serializers/mixins.py`, junto a `FrozenFieldsField`:

```json
"edit_lock": {
  "locked": true,
  "code": "posted",
  "reason": "El registro tiene efectos contables o de tesorería y no se puede modificar. Anúlelo y vuelva a crearlo.",
  "mutable_fields": ["notes"],
  "deletable": false,
  "delete_reason": "Este registro no se puede eliminar; utilice la anulación."
}
```

**Campos que siguen editables con el registro bloqueado (decisión del usuario, 2026-12-01).** `mutable_fields` = `EditPolicy.mutable_when_locked` (por defecto `{"notes"}`). Cuando el registro está bloqueado:

- El modo resuelto es `view` y el aviso aparece igual.
- El marco no deshabilita el área con un `fieldset`. Expone `readOnly: true` y `editableFields` en el contexto de `children`, y el formulario deshabilita todo campo que no esté en `editableFields`, por el mismo camino con que hoy deshabilita `frozen_fields`. Un helper `isFieldEditable(name)` del contexto evita repetir la lógica.
- El pie muestra Cancelar · «Guardar cambios» **solo** si el formulario declara alguno de esos campos (`form.fields?: string[]` en `EntityDrawerProps`). Si no declara ninguno, no hay pie.
- El PATCH envía solo los campos cambiados (`changed_fields` ya lo tolera en el backend).

Sin permiso de cambio (`change_*`), la vista es completa: no hay campos editables ni pie.

- `locked` = `EditPolicy.locked(instance)`. `reason` = `policy.locked_message`, o un motivo específico cuando el bloqueo tiene otra fuente (`pos_session_locked` → «Tiene una sesión POS abierta»). `code` es un identificador estable para pruebas y para la UI.
- Un modelo sin `edit_policy` → `{"locked": false}`.
- **Cero N+1 (invariante 14):** `locked()` puede leer un estado o un FK ya cargado. Si una política consulta relaciones, el selector la anota igual que `annotate_edit_usage`, y una prueba de cantidad de consultas lo cubre.
- `pos_session_locked` y `frozen_fields` se mantienen: el primero alimenta `edit_lock`, el segundo sigue siendo por campo.
- **También dice si se puede eliminar:** `edit_lock` incluye `deletable` y `delete_reason`, calculados con `assert_deletable` (`deletable`, `is_purgeable`). La acción destructiva del ⋮ se deshabilita con ese motivo, en vez de fallar en el servidor.
- **Solo en el detalle:** `edit_lock` va en el serializer de detalle (`retrieve`), no en los de lista. Así el riesgo de N+1 queda en una consulta por registro.

**Carga del registro.** El marco siempre pide el detalle al abrir un registro existente, con `useEntityRecord(label, id)` en `features/_shared/drawer/`, que generaliza `RecordDrawer`. Los datos de la fila (`data` en `entity-drawers.tsx`) sirven de `placeholderData`, para que la cabecera y el cuerpo pinten de inmediato. Mientras no llega el detalle, el área de trabajo queda deshabilitada y sin aviso, y el pie con el submit deshabilitado, de modo que nunca se ve un modo equivocado. Los drawers que hoy usan `data` directo (Grupo, Diario bancario…) pasan a este hook.

**Codename del permiso.** En la fase 2, cada label de §4.5 tiene un `changePermission` en la metadata de `ENTITY_REGISTRY`, verificado contra el permiso que exige su viewset (ADR-0116). Hay labels que no calzan con `{app}.change_{model}`, como `finance.bankjournal`, `settings.group`, `settings.user`, `sales.posterminal` y `pos.terminal`. Una prueba de contrato exige que cada entrada de `ENTITY_DRAWERS` con arquetipo editable lo declare.

### 4.4 API de `EntityDrawer`

Ubicación: `features/_shared/drawer/`, exportado desde `@/features/_shared` (ajustado en el plan: el marco necesita `useAuth`, `EntitySidebar` de `@/features/comments` y la carga del registro, que no corresponden a `components/shared`). Las primitivas que compone siguen en `@/components/shared`.

```tsx
interface EntityDrawerProps<T extends { id?: number | string; edit_lock?: EditLock }> {
  archetype: "catalog" | "master" | "record" | "ledger"   // "document" lo usa solo DocumentDrawerShell
  label: string                 // label de ENTITY_REGISTRY: identidad, permiso, clave del riel
  record?: T | null             // ausente → creación
  open: boolean
  onOpenChange: (open: boolean) => void
  size?: FormComplexity         // solo catalog/record; master y ledger tienen el suyo fijo
  status?: { value: string; label?: string }   // → StatusBadge en la cabecera
  actions?: DocumentActionItem[]               // → ⋮
  primaryAction?: DocumentActionItem | null    // «Siguiente paso»
  output?: DocumentOutputActions               // ADR-0169
  form?: { id: string; pending?: boolean; submitLabel?: string; fields?: string[] }  // → pie; fields: los que declara el formulario
  lockReason?: string           // solo record: texto del aviso
  isLoading?: boolean; error?: unknown        // estados (invariante 8)
  children: ReactNode | ((ctx: { mode: DrawerMode; readOnly: boolean; editableFields: string[]; isFieldEditable: (name: string) => boolean }) => ReactNode)
}

EntityDrawer.Tabs   // tabs: (DrawerLayoutTab & { form?: boolean })[]; controlado o no, como DrawerLayout
                    // en vista, solo las pestañas con form: true quedan dentro del fieldset disabled;
                    // Resumen, Relaciones y las colecciones siguen navegables (precedente: EmployeeDrawer.tsx:83-91)
summaryTab(content, opts?)          // { value: "resumen", label: "Resumen", icon, content }
relationsTab(label, id, opts?)      // DocumentRelationsTab; hidden cuando no hay id
```

- `children` como función permite que el formulario sepa si está en `readOnly` cuando lo necesita, por ejemplo para ocultar un botón «Agregar línea».
- `isLoading`/`error` usan el skeleton con forma de drawer y el error en línea de `DocumentDrawerShell`, que se mueven al marco.
- **No hay** props `className`, `headerActions`, `footer` ni `contentClassName` libres (anti-objetivo).

`DocumentDrawerShell` se reimplementa sobre el marco: su cabecera, ⋮, riel y estados pasan a ser los del marco, y conserva lo suyo (ciclo de vida, `embedded`, `DocumentHeaderSlotContext`, «Volver»). Su API pública no cambia.

### 4.5 Clasificación de los drawers actuales

| Arquetipo | Drawers |
|---|---|
| `catalog` | `UoMDrawer`, `UoMCategoryDrawer`, `CategoryDrawer`, `WarehouseDrawer`, `AttributeDrawer`, `GroupDrawer`, `TransactionNumberDrawer`, `PayrollConceptDrawer`, `DeviceDrawer`, `TerminalDrawer` (settings), `ProviderDrawer`, `BankJournalDrawer`, `CreditLineDrawer`, `AbsenceDrawer`, `CardPendingChargeDrawer` |
| `master` | `ContactDrawer`, `ProductDrawer` (+ `ProductDrawerById`, `SubscriptionRecordDrawer`), `EmployeeDrawer`, `UserDrawer`, `PartnerDrawer`, `TreasuryAccountDrawer`, `PosTerminalDrawer` (+ `ById`), `AccountDrawer` (+ `AccountRecordDrawer`), `BOMDrawer` (+ `BOMRecordDrawer`), `FiscalMatchDrawer` |
| `document` | Todo lo que ya usa `DocumentSheet`/`DocumentDrawerShell`, más `EmployeeMovementDrawer` y `JournalEntryDrawer` en su modo de registro existente |
| `record` | `TerminalSaleDrawer`, `TerminalSyncRunDrawer`, `RcvDocumentDrawer` |
| `ledger` | `LedgerDrawer`, `CreditContactLedgerDrawer`, `PayrollPaymentsDrawer` (decisión 2026-12-02: se quedan como están; no son entidades del registro y el preset `ledger` cambiaría su posición) |
| fuera de alcance | Formularios de operación (§2), wizards y el POS incrustado. `InventoryCountDetailDrawer` salió de esta fila el 2026-12-02: su «stock real» es una `EditableCollection` y la ficha es un `DocumentSheet` (`document`) |

`FiscalMatchDrawer` es editable (borrador de uniones guardado en lote con permiso `tax.change_taxperiod`), así que va en `master`: el pie envía un formulario oculto y lleva «Descartar» y el resumen del borrador a la izquierda.

`CardPendingChargeDrawer` es un formulario editable (agregar, editar, eliminar un cargo), así que va en `catalog`, no en `record`.

En el artefacto, «Diario bancario» figuraba en `ledger`. Es un formulario de configuración, así que va en `catalog`.

### 4.6 Cambios por migrar un drawer

| Se retira del drawer | Lo reemplaza |
|---|---|
| `useDrawerMode` y `mode=` en `entity-drawers.tsx` | `useEntityDrawerMode` dentro del marco |
| `<fieldset disabled={isView}>` | El marco envuelve el área de trabajo |
| `formDrawerWidth`, `side`, `fillContent`, `contentClassName="p-0"` | Preset del arquetipo (+ `size`) |
| `overrideTitle`/`overrideSubtitle` | Registry, o un override justificado |
| `FormFooter` + `CancelButton` + `SubmitButton` | `form={{ id, pending }}` |
| `FormSplitLayout` / `DrawerLayout` + `EntitySidebar` | Riel del marco |
| `headerActions` sueltos, Eliminar en el pie | `actions` → ⋮ |
| Pestañas Resumen o Relaciones armadas a mano | `summaryTab` / `relationsTab` |
| Grillas de `div` con etiqueta y valor | `Section.Row variant="stat"` |

### 4.7 Orden de entrega

Cada fase es un PR contra `master` (sin apilar, ver memoria de PRs apiladas), con pruebas y `type-check`/`lint` en verde.

0. **ADR + contrato.** ADR-0170 «Marco único y arquetipos para drawers de entidades» y `docs/20-contracts/component-entity-drawer.md`. Se actualizan `component-drawer.md` (se retira la excepción de las fichas maestras y se remite al nuevo contrato), `component-document-sheet.md` (el shell se apoya en el marco), `component-decision-tree.md` y la tabla de ruteo de `CLAUDE.md`/`docs/README.md`.
1. **Backend `edit_lock`.** `EditLockField`, que se agrega a los serializers de los modelos con `edit_policy` y de las entidades de §4.5. Pruebas de la política y de cantidad de consultas.
2. **Marco.** `EntityDrawer`, `EntityDrawer.Tabs`, `summaryTab`, `relationsTab` y `useEntityDrawerMode`, con pruebas unitarias del modo (las cinco filas de §4.3), del orden del ⋮ y de los estados, más una story por arquetipo.
3. **Piloto `catalog`:** `WarehouseDrawer` y `UoMDrawer`. Revisión en el navegador por el usuario antes de seguir.
4. **Resto de `catalog`.**
5. **Piloto `master`:** `ContactDrawer`. Revisión en el navegador. Después, el resto de `master`.
6. **`record` y `ledger`.**
7. **`DocumentDrawerShell` sobre el marco** (cabecera, ⋮, riel y estados; sin modo por política ni aviso). Pruebas existentes de los documentos en verde, sin cambios visibles.
   *Hecho (2026-12-02):* el marco visual es `DrawerFrame` (`components/shared`, sin dependencias de features): `Drawer` + skeleton + error en línea + aviso. `EntityDrawer` y `DocumentDrawerShell` lo usan; así el shell no importa de `features/_shared` y sus ~12 llamadores no cambian. `DrawerFrame.mode` solo tiñe la superficie y se retira con `Drawer.mode` en la fase 8.
   Cada fase de migración incluye **todos los que llaman** al drawer, no solo su entrada en `entity-drawers.tsx`. Al 2026-12-01 hay unos 33 archivos fuera del registro (páginas de lista, otras features) que abren drawers `catalog`/`master` con `mode=`; esos `mode=` se quitan en el mismo PR que migra el drawer.
8. **Cierre.** *Hecho parcialmente (2026-12-02):* la prueba de contrato `lib/__tests__/entity-drawers.frame.contract.test.ts` clasifica cada entrada de `ENTITY_DRAWERS` (entity / document / excepción con motivo) y falla si aparece una sin clasificar. **No se retiran** `FormSplitLayout`, `useDrawerMode` ni `Drawer.mode`: aún los usan `JournalEntryDrawer`, `EmployeeMovementDrawer`, `RcvImportDrawer`, `PaymentDrawer`, `PaymentFormDrawer`, `TransferDrawer`, `LedgerDrawer`, los préstamos y el módulo de ajustes (formularios de operación y dos drawers por migrar: `EmployeeMovementDrawer` → document, `RcvImportDrawer` → record). Su retiro queda para cuando esos consumidores se migren o se declaren fuera de alcance. Se retiran `FormSplitLayout`, `useDrawerMode` y la prop `mode` de `Drawer` (si no quedan consumidores fuera del alcance; los formularios de operación no la usan en `view`). Prueba de contrato: toda entrada de `ENTITY_DRAWERS` fuera de la lista de excepciones renderiza `EntityDrawer` o `DocumentDrawerShell`.

## 5. Restricciones

- Las 14 invariantes globales, en especial: 4 (sin `@/lib/api` en componentes, el hook de modo va en `features/_shared`), 6 (barrel), 7 (`StatusBadge`), 8 (estados), 9 (formularios con `react-hook-form` + `schema.ts`), 13 (las tablas del cuerpo `ledger`/Relaciones son entity-view) y 14 (cero N+1 en `edit_lock`).
- Cambiar los contratos `component-drawer.md` y `component-document-sheet.md` requiere ADR (invariante 12): ADR-0170.
- Hooks con `useEffect`/`useRef` llevan `"use client"` (memoria del proyecto).
- El trabajo se hace en un git worktree propio, porque el usuario comparte el checkout.
- Servidor de desarrollo con Next 16.1.1 (la CPU no soporta ≥16.4). No se agregan dependencias.

## 6. Decisiones que quedan al implementador

- La forma interna del componente (composición sobre `Drawer` + `DrawerLayout`) y el nombre de archivos dentro de `components/shared/EntityDrawer/`.
- El texto exacto de los motivos de bloqueo que no vienen del backend.
- Si `summaryTab` y `relationsTab` son funciones o componentes, siempre que la API de §4.4 se mantenga.
- El orden interno de la migración dentro de cada fase.
- **Decisiones mías** (el usuario no las tomó explícitamente; revisar al leer):
  - `AbsenceDrawer` y `CreditLineDrawer` como `catalog`, no `master`.
  - `BankJournalDrawer` en `catalog` (corrige el artefacto).
  - Los formularios de operación y `InventoryCountDetailDrawer` quedan fuera de alcance.
  - Se retira la insignia «Vista» y el fondo gris del modo vista; los reemplaza el aviso con el motivo.
  - El permiso de edición se resuelve con el codename de Django `{app}.change_{model}`.
  - Número de ADR: 0170.
  - Respuestas a la revisión: el marco siempre pide el detalle (fila como `placeholderData`); `edit_lock` solo en el detalle; `deletable`/`delete_reason` en `edit_lock`; `changePermission` declarado por label y verificado con una prueba; pestañas con `form: true` como únicas deshabilitadas en vista; la migración incluye a quienes llaman al drawer fuera del registro.
- **Decididas por el usuario (2026-12-01):** opción A (marco y composiciones); modo B (editable según política); los documentos sin modo por política ni aviso (1a); campos de `mutable_when_locked` editables con el registro bloqueado (2a).

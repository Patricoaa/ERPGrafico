# Section.Row en configuración global: Workflow — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrar las 4 pestañas de «Configuración global → Workflow» y el modal de políticas a `Section` + `Section.Row`.

**Architecture:** Un control compartido por las filas (`AssignmentControl`: segmentado Usuario/Grupo sobre su selector, como `DiscountPermissionControl` de Ventas) reemplaza el toggle propio y las tarjetas. Formularios, autosave y payloads no cambian.

**Tech Stack:** Next.js 16, react-hook-form + Zod, Tailwind 4, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-04-settings-section-rows-design.md` (fase 2) + `~/.opencode/plan/2026-12-04-settings-section-migration-plan.md` (D3, D4).

## Global Constraints

- Rama `feat/settings-global-section-rows`; verificarla antes de cada commit; sin push.
- Sin cambios en esquemas Zod, hooks de datos, `useAutoSaveForm` (`debounceMs: 400`) ni payloads.
- Ayuda informativa en la `description` de la sección; no `Section.Note`.
- Componentes compartidos por barrel; cero `any`; sin colores Tailwind crudos.
- Comandos desde `frontend/` con `nvm use 24`; lint con `NODE_OPTIONS=--max-old-space-size=8192`.

## Diferencias con el plan base

- Sin icono repetido ni chip con código técnico en cada fila (además, `leading` no convive con `stackControl`).
- Toggle y selector van apilados en una columna (patrón Ventas), no en una línea: en línea no queda ancho para el título.

## Review Focus

1. Cambiar de Usuario a Grupo: se guarda con `assigned_user: null`, nunca ambos (test Task 2).
2. Volver a pulsar la opción ya activa del segmentado: no deja el modo vacío (test Task 2).
3. Día fuera de 1–28 o vacío: no se guarda (test Task 2).
4. Política con `document_type` desconocido: la fila muestra el código y el modal conserva «Legado: …» (test Task 4).
5. Nombres largos de usuario o grupo truncan dentro de la columna (revisión en navegador).

---

### Task 1: `ariaLabel` en `UserSelector` y `GroupSelector`

**Files:**
- Modify: `frontend/components/selectors/UserSelector.tsx`, `GroupSelector.tsx`; `docs/20-contracts/component-selectors.md`
- Create: `frontend/components/selectors/__tests__/UserGroupSelector.test.tsx`

**Interfaces:**
- Produces: `ariaLabel?: string` en ambos; se aplica como `aria-label` del disparador solo con `variant="inline"` (igual que `AccountSelector`).

- [ ] **Step 1:** Tests: para cada selector, `render(<X variant="inline" ariaLabel="Responsable" …/>)` → `getByRole("combobox", { name: "Responsable" })`. Mockear sus hooks de búsqueda (`useUserSearch`/`useSingleUser`, `useGroupSearch`/`useSingleGroup`).
- [ ] **Step 2:** Correr → FAIL.
- [ ] **Step 3:** Implementar y documentar la prop.
- [ ] **Step 4:** Correr → PASS. Commit: `feat(selectors): ariaLabel en los selectores inline de usuario y grupo`.

### Task 2: Aprobaciones y Tareas

**Files:**
- Create: `frontend/features/workflow/components/AssignmentControl.tsx`
- Modify: `frontend/features/workflow/components/WorkflowSettings.tsx`
- Create: `frontend/features/workflow/components/__tests__/WorkflowSettings.test.tsx`

**Interfaces:**
- Produces:

```ts
interface AssignmentControlProps {
    label: string                       // nombre de la tarea o evento
    mode: "user" | "group"
    userValue: number | null
    groupValue: number | null           // GroupSelector valueMode="id"
    onModeChange: (mode: "user" | "group") => void
    onUserChange: (value: number | null) => void
    onGroupChange: (value: number | null) => void
    status: AutoSaveStatus
    children?: React.ReactNode          // campo extra sobre el segmentado (día de generación)
}
```

Columna `w-full @md:w-64`: `children`; fila con `ToggleGroup type="single" variant="segmented"` (ítems «Usuario» / «Grupo» con icono, `aria-label={`Tipo de responsable: ${label}`}`) y el indicador de guardado (`RowSaveIndicator`, movido aquí) a la derecha; selector `variant="inline"` con `ariaLabel={`Responsable: ${label}`}`. `onValueChange` ignora valores distintos de `user`/`group`.

Layout (cada fila `stackControl`, título = `name`, descripción = `description`):

| Pestaña | Section | Descripción de la sección | Filas |
|---|---|---|---|
| approvals | «Reglas de asignación» | «Un usuario recibe la tarea directamente; un grupo la deja disponible para cualquiera de sus miembros.» | `TASK_TYPES` (7) |
| tasks | «Tareas por etapa (HUB)» | «Se generan y completan automáticamente según el flujo del sistema.» | `HUB_TASK_TYPES` (5) |
| tasks | «Tareas recurrentes mensuales» | «El día de generación indica cuándo se crea la tarea del periodo anterior.» | `RECURRENT_TASK_TYPES` (3) |

Fila recurrente: `children` = texto «Día de generación» + `Input` numérico `w-20 h-control-md font-mono`, `min=1 max=28`, `aria-label={`Día de generación: ${name}`}`; `status` = estado combinado actual.

- [ ] **Step 1:** Tests con `useAutoSaveForm` real. Mockear `../../hooks/useWorkflowQueries` (conservando `workflowKeys`), `../../hooks/useWorkflowMutations`, `@tanstack/react-query` (`useQueryClient`), `@/lib/invalidation`, y `UserSelector`/`GroupSelector` como botones que llaman `onChange(3)` / `onChange(5)` y muestran su `ariaLabel`.
  - «aprobaciones lista 7 filas en una sección»: heading «Reglas de asignación», 7 `listitem`.
  - «cambiar a grupo y elegirlo guarda sin usuario»: regla `{ id: 1, task_type: "OT_MATERIAL_APPROVAL", assigned_user: 3, assigned_group: null }`; pulsar «Grupo», elegir → `updateAssignmentRule({ id: 1, data: { task_type: "OT_MATERIAL_APPROVAL", assigned_user: null, assigned_group: 5 } })`.
  - «pulsar la opción activa no cambia el modo»: pulsar «Usuario» otra vez → sigue `aria-checked`/`aria-pressed` en Usuario y no hay guardado.
  - «sin regla previa crea una»: `createAssignmentRule` con `task_type` y `assigned_group: 5`.
  - «tareas separa HUB y recurrentes»: 2 headings, 8 filas, 3 spinbuttons «Día de generación: …».
  - «día válido se guarda, fuera de rango no»: `15` → `updateWorkflowSettings({ f29_creation_day: 15 })`; `40` → no se llama.
- [ ] **Step 2:** Correr → FAIL.
- [ ] **Step 3:** Implementar; borrar `AssignmentModeToggle`, `AssignmentSelector`, `RowShell` si ya no se usan tras Task 3 (en esta tarea notificaciones aún usa los dos primeros) y las dos `Card` de ayuda de estas pestañas.
- [ ] **Step 4:** Correr → PASS. `npm run type-check`. Commit: `refactor(workflow): aprobaciones y tareas en Section.Row`.

### Task 3: Notificaciones

**Files:** Modify `WorkflowSettings.tsx` y su test.

**Interfaces:** Consumes `AssignmentControl` (Task 2).

Section «Reglas de notificación», descripción «Quién recibe las alertas de campana. «Notificar al creador» avisa a quien inició el proceso; los grupos permiten sumar equipos completos.»

| Fila | Control |
|---|---|
| Aprobaciones de Crédito (POS) | `AssignmentControl` |
| Notificar al creador — «Quien inició la solicitud de crédito recibe la respuesta.» | `Switch` (`aria-label="Notificar al creador"`), mismo formulario que la fila POS |
| Órdenes de Compra (Suscripciones) | `AssignmentControl` |
| Alerta de Margen Bajo | `AssignmentControl` |
| Umbral de margen — «Porcentaje mínimo antes de alertar. 0 = apagado.» (`stackControl`) | `Input` numérico (`aria-label="Umbral de margen (%)"`, `step=0.01`, `min=0`) + «%» + indicador; formulario propio actual |

- [ ] **Step 1:** Tests: «muestra 5 filas»; «notificar creador guarda con la regla POS» → `updateNotificationRule({ id, data: { notification_type: "POS_CREDIT_APPROVAL", assigned_user: 3, assigned_group: null, notify_creator: false } })`; «umbral guarda» → `updateWorkflowSettings({ low_margin_threshold_percent: 12.5 })`.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar; borrar `AssignmentModeToggle`, `AssignmentSelector`, `RowShell`, la tarjeta de ayuda y los imports sin uso. **Step 4:** PASS.
- [ ] **Step 5:** Commit: `refactor(workflow): notificaciones en Section.Row`.

### Task 4: Políticas, modal y cierre

**Files:**
- Modify: `frontend/features/workflow/components/ApprovalPoliciesView.tsx`; `docs/10-architecture/adr/0174-ajustes-en-section-row.md`; `frontend/lib/__tests__/form-surfaces.baseline.json`
- Create: `frontend/features/workflow/components/__tests__/ApprovalPoliciesView.test.tsx`

Lista: `Section` «Políticas de aprobación», descripción «Se activan al aprobar un documento del tipo indicado; con monto mínimo, solo si lo supera. Para exigir varias aprobaciones, asigna la tarea a un grupo.», `count={policies.length}`, `actions` = `Section.Action` «Nueva política» (icono `Plus`), `isEmpty` con `emptyTitle="Sin políticas configuradas"` y `emptyDescription="Crea una política para controlar quién puede aprobar cada tipo de documento."`.
Fila: título = etiqueta de `DOCUMENT_TYPES` o el código; descripción = código en `font-mono` y debajo el resumen unido con « · »: «1 aprobación» / «N aprobaciones», «monto mínimo {formatCurrency(Number(min_amount))}», «permiso X», «sin auto-aprobación». `actions` = `DataCell.Action` `edit` y `delete` con `aria-label` «Editar política: {título}» / «Eliminar política: {título}».

Modal (mismo `BaseModal size="md"`, footer y `id="policy-form"`): `Section` «Datos de la política» con 5 filas `stackControl` salvo el switch: Tipo de documento (`Select` compartido vía `Controller`, conserva «Legado: …»), Monto mínimo (opcional), Permiso requerido (opcional), Aprobaciones requeridas, Prohibir auto-aprobación (`Switch`). Mismos textos de ayuda y errores (`role="alert"`); inputs con `register` como hoy.

ADR-0174: añadir «Excepción: el modal de política (5 campos) usa filas para igualar la vista que lo abre.»

- [ ] **Step 1:** Tests: «muestra nombre humano, código y resumen»; «tipo desconocido usa el código»; «sin políticas muestra el vacío y permite crear»; «editar y guardar conserva los valores» → `save` con `{ id, document_type, min_amount, required_permission, forbid_self_approval, approvals_required }` iguales a los de la política; «política legada ofrece Legado: x.y»; «eliminar pide confirmación» → `remove(id)` solo tras «Eliminar». Mockear `@/components/ui/select` como `<select>` nativo.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS.
- [ ] **Step 5:** `FORM_SURFACES_BASELINE=1 npx vitest run lib/__tests__/form-surfaces.contract.test.ts`; el diff solo elimina la entrada de `WorkflowSettings.tsx`.
- [ ] **Step 6:** `npm run type-check`, lint, `npx vitest run lib/__tests__ features/workflow features/settings components/selectors components/shared/Section` (si `no-unsafe.contract` agota memoria, correrlo aparte).
- [ ] **Step 7:** Commit: `refactor(workflow): políticas de aprobación en Section.Row`.
- [ ] **Step 8:** Revisión final con un revisor **Sonnet**. Luego revisión del usuario en navegador (4 pestañas, crear/editar/eliminar política, nombres largos, ancho angosto).

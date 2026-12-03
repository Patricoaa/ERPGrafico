# Marco EntityDrawer + piloto Catálogo — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar las fases 0–3 del spec: ADR-0170 y su contrato, `edit_lock` en el backend, el marco `EntityDrawer` (con modo según permiso y política) y la migración piloto de `WarehouseDrawer` y `UoMDrawer` al arquetipo `catalog`.

**Architecture:** El backend expone en el detalle de cada registro un `edit_lock` calculado desde `EditPolicy`. En el frontend, `resolveEntityDrawerMode` (función pura) decide el modo y `EntityDrawer` (`features/_shared/drawer/`) compone las primitivas existentes (`Drawer`, `DrawerLayout`, `Banner`, `DocumentActionsMenu`, `FormFooter`, `EntitySidebar`) según el arquetipo. Los drawers piloto declaran solo la entidad, el arquetipo, las acciones y el formulario.

**Tech Stack:** Django 5 + DRF (pytest); Next.js 16, React, TypeScript, TanStack Query, react-hook-form + Zod, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-01-entity-drawer-archetypes-design.md`

**Alcance de este plan:** fases 0, 1, 2 y 3 del spec §4.7. Las fases 4–8 (resto de `catalog`, `master`, `record`/`ledger`, `DocumentDrawerShell` y cierre) van en planes posteriores, después de la revisión del piloto en el navegador.

## Global Constraints

- Las 14 invariantes de `CLAUDE.md`, en especial: cero `any`; sin colores raw de Tailwind; imports entre features solo por barrel; sin `@/lib/api` en componentes; sin `useQuery`/`useMutation` en componentes; `StatusBadge` como único renderizador de estado; formularios con `react-hook-form` + `zodResolver`; vistas de Django de ≤ 20 líneas; cero N+1.
- **Ubicación (desviación del spec §4.4, decisión del plan):** `EntityDrawer` vive en `frontend/features/_shared/drawer/` y se exporta desde `@/features/_shared`, no en `components/shared/`. Necesita `useAuth`, `EntitySidebar` (`@/features/comments`) y la carga del registro, que no corresponden a `components/shared`. La Task 1 deja el spec y el ADR alineados con esto.
- **Sin props de escape** en `EntityDrawer`: nada de `className`, `headerActions`, `footer` ni `contentClassName` (spec §2, anti-objetivos).
- Los hooks con `useEffect`/`useRef` llevan `"use client"`.
- Todo el trabajo va en el worktree `/home/pato/Nextcloud/Pato/Aplicaciones/ERPGrafico-wt-drawers`, rama `feat/entity-drawer-archetypes`. No se usa `git stash`. Se hace un PR por fase contra `master`, sin apilar.
- Textos de UI en español. Motivos de bloqueo fijados por el spec:
  - Sin permiso: `No tienes permiso para editar {título en minúsculas de ENTITY_REGISTRY}`
  - Submit: `Crear {título}` en creación, `Guardar cambios` en edición.
- Comandos:
  - Backend, desde `backend/`: `DEBUG=1 CACHE_BACKEND=locmem CHANNEL_BACKEND=locmem /home/pato/Nextcloud/Pato/Aplicaciones/ERPGrafico/backend/venv/bin/python -m pytest <ruta> -q`
  - Frontend, desde `frontend/` con Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`): `npx vitest run <ruta>`, `npm run type-check`, `npm run lint`

## Review Focus

1. **Detalle aún no cargado.** La pestaña se abre con la fila de la lista, sin `edit_lock`: el formulario debe quedar deshabilitado y el submit apagado hasta que llegue el detalle, nunca editable por un instante. → test en Task 4.
2. **Superusuario sin la lista de permisos.** `is_superuser` con `permissions: []` debe abrir en edición. → test en Task 3 (usar `can()` de `useAuth`, no `permissions.includes`).
3. **Modelo sin `edit_policy` (Bodega).** El detalle debe traer `{"locked": false, …}` y nunca romper el serializer; la lista no debe traer `edit_lock`. → tests en Task 2.
4. **Registro bloqueado con notas editables sin un campo `notes` en el formulario.** Sin pie, sin submit, solo el aviso. → test en Task 4.
5. **Creación desde la página de lista (`EntityPanelTab`)** sin registro ni `id`: modo `create`, sin riel, sin ⋮ y pie «Crear bodega». → test en Task 5.

---

### Task 1: ADR-0170 y contrato `component-entity-drawer.md` (fase 0)

**Files:**
- Create: `docs/10-architecture/adr/0170-marco-unico-drawers-de-entidades.md`
- Create: `docs/20-contracts/component-entity-drawer.md`
- Modify: `docs/10-architecture/adr/README.md` (fila 0170 después de la 0169)
- Modify: `docs/20-contracts/component-drawer.md` (§«Excepciones documentadas»: se reemplaza la excepción de las fichas maestras por un enlace al contrato nuevo; en §DrawerLayout, una nota de que los drawers de entidades lo usan a través de `EntityDrawer`)
- Modify: `docs/20-contracts/component-document-sheet.md` (§2: una línea que indica que `DocumentDrawerShell` pasará a apoyarse en el marco en la fase 7, sin modo por política ni aviso)
- Modify: `docs/20-contracts/component-decision-tree.md` (entrada «drawer de entidad → `EntityDrawer` + arquetipo»)
- Modify: `CLAUDE.md` y `docs/README.md` (fila de ruteo: «Entity drawer frame / arquetipo / modo vista-edición / edit_lock» → contrato + ADR-0170)
- Modify: `docs/superpowers/specs/2026-12-01-entity-drawer-archetypes-design.md` §4.4 (ubicación `features/_shared/drawer/`)

**Interfaces:**
- Produces: el contrato con los nombres públicos que usan las Tasks 2–7: `edit_lock` (`locked`, `code`, `reason`, `mutable_fields`, `deletable`, `delete_reason`), `EntityDrawer`, `EntityDrawerArchetype`, `resolveEntityDrawerMode`, `useEntityRecord`, `changePermission`.

- [ ] **Step 1: Preparar el worktree para correr las pruebas del frontend**

Run: `cd /home/pato/Nextcloud/Pato/Aplicaciones/ERPGrafico-wt-drawers/frontend && ln -s /home/pato/Nextcloud/Pato/Aplicaciones/ERPGrafico/frontend/node_modules node_modules && source ~/.nvm/nvm.sh && nvm use 24 && npx vitest run components/shared/__tests__/DrawerLayout.test.tsx`
Expected: PASS (la línea base corre en el worktree). No se commitea el symlink: verificar con `git status` que no aparece (`node_modules` está en `.gitignore`).

- [ ] **Step 2: Escribir el ADR-0170**

Formato de la cabecera igual a la de ADR-0169 (`id`, `title`, `status: Accepted`, `date: 2026-12-01`). Secciones: Contexto (censo y problemas del spec §1), Decisión (spec §4.1–§4.4, con las dos decisiones del usuario: documentos sin modo por política (1a) y campos de `mutable_when_locked` editables (2a)), Alternativas (spec §3), Consecuencias (fases de §4.7; `FormSplitLayout`, `useDrawerMode` y `Drawer.mode` se retiran en la fase 8). **Enmienda** `component-drawer.md` y `component-document-sheet.md`.

- [ ] **Step 3: Escribir `component-entity-drawer.md`**

Frontmatter como el de `component-section.md` (`layer: 20-contracts`, `status: active`, `last_review: 2026-12-01`). Contenido:
- Marco (tabla de zonas del spec §4.1)
- Arquetipos: árbol de decisión y tabla de presets (§4.2)
- Modo (tabla de §4.3), forma de `edit_lock`
- API de `EntityDrawer` (§4.4, con la ruta `@/features/_shared`)
- Tabla «se retira / lo reemplaza» (§4.6)
- Anti-patrones: props de escape, vista elegida a mano, `fieldset` propio en el formulario, `overrideTitle` sin justificación

- [ ] **Step 4: Actualizar los contratos, el ruteo y el spec (lista de Files)**

- [ ] **Step 5: Verificar que los enlaces de la documentación resuelven**

Run (desde `backend/`): `DEBUG=1 CACHE_BACKEND=locmem CHANNEL_BACKEND=locmem /home/pato/Nextcloud/Pato/Aplicaciones/ERPGrafico/backend/venv/bin/python -m pytest core/tests/test_docs_links.py -q`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add docs CLAUDE.md
git commit -m "docs(adr): ADR-0170 marco único y arquetipos para drawers de entidades"
```

---

### Task 2: `edit_lock` en el backend (fase 1)

**Files:**
- Modify: `backend/core/edit_policy.py` (función `edit_lock(instance) -> dict`)
- Modify: `backend/core/serializers/mixins.py` (`EditLockField`, `EditLockDetailMixin`)
- Modify: `backend/inventory/serializers.py` (`UoMSerializer`, `WarehouseSerializer`)
- Test: `backend/core/tests/test_edit_lock.py`

**Interfaces:**
- Produces: en el detalle (`retrieve`, `update`, `partial_update`) de `/api/inventory/uoms/{id}/` y `/api/inventory/warehouses/{id}/`, el campo `edit_lock: {"locked": bool, "code": str | None, "reason": str | None, "mutable_fields": list[str], "deletable": bool, "delete_reason": str | None}`. Ausente en `list`.

- [ ] **Step 1: Escribir las pruebas que fallan**

```python
# backend/core/tests/test_edit_lock.py
import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from core.edit_policy import DRAFT_ONLY_DOCUMENT, EditPolicy, edit_lock
from inventory.models import UoM, Warehouse

UNLOCKED = {"locked": False, "code": None, "reason": None, "mutable_fields": [], "deletable": True, "delete_reason": None}


class _Doc:  # stand-in con la forma de un TransactionalDocument
    def __init__(self, status, journal_entry_id=None):
        self.pk, self.status, self.journal_entry_id = 1, status, journal_entry_id
    edit_policy = DRAFT_ONLY_DOCUMENT


def test_posted_document_is_locked_with_notes_mutable():
    lock = edit_lock(_Doc("CONFIRMED"))
    assert lock["locked"] is True
    assert lock["code"] == "posted"
    assert lock["reason"] == DRAFT_ONLY_DOCUMENT.locked_message
    assert lock["mutable_fields"] == ["notes"]
    assert lock["deletable"] is False
    assert lock["delete_reason"] == "Este registro no se puede eliminar; utilice la anulación."


def test_draft_document_is_unlocked():
    assert edit_lock(_Doc("DRAFT"))["locked"] is False


@pytest.mark.django_db
def test_model_without_policy_is_unlocked():
    wh = Warehouse.objects.create(name="Central", code="BOD-01")
    assert edit_lock(wh) == UNLOCKED


@pytest.mark.django_db
def test_detail_exposes_edit_lock_and_list_does_not(api_client):
    wh = Warehouse.objects.create(name="Central", code="BOD-01")
    detail = api_client.get(f"/api/inventory/warehouses/{wh.pk}/").data
    assert detail["edit_lock"] == UNLOCKED
    listing = api_client.get("/api/inventory/warehouses/").data
    rows = listing["results"] if isinstance(listing, dict) else listing
    assert all("edit_lock" not in row for row in rows)


@pytest.mark.django_db
def test_uom_detail_edit_lock_adds_no_queries(api_client, uom):
    url = f"/api/inventory/uoms/{uom.pk}/"
    api_client.get(url)  # calienta caches de permisos
    with CaptureQueriesContext(connection) as with_lock:
        api_client.get(url)
    # El policy de UoM no tiene editable_statuses ni is_locked: edit_lock no consulta la BD.
    assert len(with_lock) <= _baseline_queries(api_client, url)
```

`_baseline_queries` es un helper del archivo de prueba: mide el mismo GET con `EditLockDetailMixin` desactivado mediante `monkeypatch.setattr` sobre `UoMSerializer.edit_lock_enabled = False`. El atributo de clase `edit_lock_enabled: bool = True` vive en el mixin para que la prueba lo pueda apagar. Los fixtures `api_client` y `uom` ya existen en `conftest.py` (ver `test_master_data_frozen_fields.py`).

- [ ] **Step 2: Correr las pruebas y verificar que fallan**

Run: `… -m pytest core/tests/test_edit_lock.py -q`
Expected: FAIL con `ImportError: cannot import name 'edit_lock'`

- [ ] **Step 3: Implementar `edit_lock(instance: Any) -> dict[str, Any]` en `core/edit_policy.py`**

- Sin policy → `UNLOCKED` (con `deletable: True`).
- `locked` = `policy.locked(instance)`.
- `code` = `"posted"` si está bloqueado, si no `None`.
- `reason` = `policy.locked_message` si está bloqueado.
- `mutable_fields` = `sorted(policy.mutable_when_locked)` si está bloqueado, si no `[]`.
- `deletable` / `delete_reason`: se calculan llamando a `policy.assert_deletable(instance)` dentro de `try/except DocumentLockedError`, y `delete_reason` toma el mensaje de la excepción (`str(exc)` o su `message`, según exponga `DomainError`).

- [ ] **Step 4: Implementar `EditLockField(ReadOnlyField)` y `EditLockDetailMixin` en `core/serializers/mixins.py`**

`EditLockField` sigue el patrón de `FrozenFieldsField` (`source="*"`, `to_representation` → `edit_lock(instance)`). `EditLockDetailMixin` tiene el atributo `edit_lock_enabled = True` y, en `get_fields()`, agrega `fields["edit_lock"] = EditLockField()` salvo que `self.context["view"].action == "list"` o que `edit_lock_enabled` sea `False` (el mismo patrón que `core/serializers/__init__.py:64-66` usa con `permissions`).

- [ ] **Step 5: Aplicar el mixin a `UoMSerializer` y `WarehouseSerializer`**

`class UoMSerializer(EditLockDetailMixin, serializers.ModelSerializer)`. En `WarehouseSerializer` no hace falta agregar el campo a `Meta.fields`, porque `get_fields` lo inyecta.

- [ ] **Step 6: Correr las pruebas nuevas y las de la política**

Run: `… -m pytest core/tests/test_edit_lock.py core/tests/test_edit_policy.py core/tests/test_master_data_frozen_fields.py inventory -q`
Expected: PASS

- [ ] **Step 7: Lint y commit**

Run: `ruff check core inventory` (desde `backend/`). Expected: sin errores.

```bash
git add backend/core backend/inventory
git commit -m "feat(core): edit_lock en el detalle de registros con EditPolicy (ADR-0170)"
```

---

### Task 3: Modo del drawer y permiso de edición (fase 2a)

**Files:**
- Modify: `frontend/lib/edit-policy.ts` (`EditLock`, `editLockOf`)
- Modify: `frontend/lib/entity-registry.ts` (`EntityMetadata.changePermission?: string`; valor en `inventory.warehouse` e `inventory.uom`)
- Create: `frontend/features/_shared/drawer/resolveEntityDrawerMode.ts`
- Create: `frontend/features/_shared/drawer/useEntityDrawerMode.ts`
- Modify: `frontend/features/_shared/drawer/index.ts`, `frontend/features/_shared/index.ts` (exports)
- Test: `frontend/features/_shared/drawer/__tests__/resolveEntityDrawerMode.test.ts`

**Interfaces:**
- Produces:
  - `type EditLock = { locked: boolean; code: string | null; reason: string | null; mutable_fields: string[]; deletable: boolean; delete_reason: string | null }`
  - `editLockOf(entity: unknown): EditLock | null`. Devuelve `null` si el registro no trae `edit_lock`.
  - `type EntityDrawerArchetype = "catalog" | "master" | "record" | "ledger"`
  - `interface EntityDrawerModeInput { archetype: EntityDrawerArchetype; hasRecord: boolean; recordPending: boolean; canChange: boolean; lock: EditLock | null; entityTitle: string; recordLockReason?: string }`
  - `interface EntityDrawerModeResult { mode: "create" | "edit" | "view"; readOnly: boolean; lockReason: string | null; editableFields: string[]; pending: boolean }`
  - `resolveEntityDrawerMode(input: EntityDrawerModeInput): EntityDrawerModeResult`
  - `useEntityDrawerMode(label: string, record: unknown, opts: { archetype: EntityDrawerArchetype; recordPending: boolean; recordLockReason?: string }): EntityDrawerModeResult`. Lee `can()` de `useAuth` y `changePermission` del registry; si falta `changePermission`, usa `` `${app}.change_${model}` `` del label.

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
import { describe, it, expect } from "vitest"
import { resolveEntityDrawerMode } from "../resolveEntityDrawerMode"
import type { EditLock } from "@/lib/edit-policy"

const base = { archetype: "catalog" as const, hasRecord: true, recordPending: false, canChange: true, lock: null, entityTitle: "Bodega" }
const locked: EditLock = { locked: true, code: "posted", reason: "Tiene efectos contables.", mutable_fields: ["notes"], deletable: false, delete_reason: null }

describe("resolveEntityDrawerMode", () => {
    it("sin registro → create", () => {
        expect(resolveEntityDrawerMode({ ...base, hasRecord: false })).toMatchObject({ mode: "create", readOnly: false, lockReason: null })
    })
    it("record y ledger → view siempre; ledger sin motivo", () => {
        expect(resolveEntityDrawerMode({ ...base, archetype: "record", recordLockReason: "Registro importado desde TUU" }))
            .toMatchObject({ mode: "view", readOnly: true, lockReason: "Registro importado desde TUU", editableFields: [] })
        expect(resolveEntityDrawerMode({ ...base, archetype: "ledger" })).toMatchObject({ mode: "view", lockReason: null })
    })
    it("sin permiso → view con motivo, sin campos editables aunque haya lock", () => {
        expect(resolveEntityDrawerMode({ ...base, canChange: false, lock: locked }))
            .toMatchObject({ mode: "view", lockReason: "No tienes permiso para editar bodega", editableFields: [] })
    })
    it("bloqueado por política → view con el motivo del backend y mutable_fields", () => {
        expect(resolveEntityDrawerMode({ ...base, lock: locked }))
            .toMatchObject({ mode: "view", readOnly: true, lockReason: "Tiene efectos contables.", editableFields: ["notes"] })
    })
    it("sin bloqueo → edit", () => {
        expect(resolveEntityDrawerMode({ ...base, lock: { ...locked, locked: false, mutable_fields: [] } }))
            .toMatchObject({ mode: "edit", readOnly: false })
    })
    it("detalle pendiente → readOnly y pending, sin motivo", () => {
        expect(resolveEntityDrawerMode({ ...base, recordPending: true }))
            .toMatchObject({ mode: "edit", readOnly: true, pending: true, lockReason: null, editableFields: [] })
    })
})
```

Agregar en el mismo archivo un `describe("useEntityDrawerMode")` con `vi.mock("@/contexts/AuthContext")`:
- `user: { is_superuser: true, permissions: [] }` → `mode: "edit"` (Review Focus 2).
- `can` devuelve `false` → `mode: "view"`.
- Se verifica que `can` recibe `"inventory.change_warehouse"`.

- [ ] **Step 2: Correr y verificar que fallan**

Run: `npx vitest run features/_shared/drawer/__tests__/resolveEntityDrawerMode.test.ts`
Expected: FAIL (módulo inexistente)

- [ ] **Step 3: Implementar `EditLock` / `editLockOf` en `lib/edit-policy.ts`**

`editLockOf` valida la forma con un type guard (`unknown` → `EditLock`) y descarta los elementos de `mutable_fields` que no sean string (mismo criterio que `frozenFieldsOf`).

- [ ] **Step 4: Implementar `resolveEntityDrawerMode` y `useEntityDrawerMode`**

El orden de las reglas es el de la tabla del spec §4.3, con `recordPending` evaluado antes que permiso y lock. El título va en minúsculas en el motivo («bodega»). `changePermission` vale `"inventory.change_warehouse"` en `inventory.warehouse` y `"inventory.change_uom"` en `inventory.uom` (los exige `StandardizedModelPermissions`: `%(app_label)s.change_%(model_name)s`).

- [ ] **Step 5: Correr las pruebas y el type-check**

Run: `npx vitest run features/_shared/drawer/__tests__/resolveEntityDrawerMode.test.ts lib/__tests__/entity-registry.test.ts && npm run type-check`
Expected: PASS / sin errores

- [ ] **Step 6: Commit**

```bash
git add frontend/lib frontend/features/_shared
git commit -m "feat(drawer): modo del drawer según permiso y edit_lock (ADR-0170)"
```

---

### Task 4: Componente `EntityDrawer` (fase 2b)

**Files:**
- Create: `frontend/features/_shared/drawer/EntityDrawer.tsx`
- Create: `frontend/features/_shared/drawer/entityDrawerPresets.ts`
- Create: `frontend/features/_shared/drawer/EntityDrawerTabs.tsx` (`EntityDrawer.Tabs`, `summaryTab`, `relationsTab`)
- Modify: `frontend/features/_shared/drawer/index.ts`, `frontend/features/_shared/index.ts`
- Test: `frontend/features/_shared/drawer/__tests__/EntityDrawer.test.tsx`

**Interfaces:**
- Consumes: `useEntityDrawerMode`, `EntityDrawerArchetype` (Task 3); `Drawer`, `DrawerLayout`, `Banner`, `DocumentActionsMenu`, `DocumentActionItem`, `DocumentOutputActions`, `FormFooter`, `CancelButton`, `SubmitButton`, `SkeletonShell`, `StatusBadge` de `@/components/shared`; `EntitySidebar` de `@/features/comments`; `useDrawerIdentity`; `formDrawerWidth`/`FormComplexity` de `@/lib/form-widths`; `DocumentRelationsTab` de `@/features/documents`.
- Produces:

```ts
interface EntityDrawerContext { mode: "create" | "edit" | "view"; readOnly: boolean; editableFields: string[]; isFieldEditable: (name: string) => boolean }

interface EntityDrawerProps {
  archetype: EntityDrawerArchetype
  label: string
  record?: ({ id?: number | string } & Record<string, unknown>) | null
  recordPending?: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  size?: FormComplexity
  status?: { value: string; label?: string }
  actions?: DocumentActionItem[]
  primaryAction?: DocumentActionItem | null
  output?: DocumentOutputActions
  form?: { id: string; pending?: boolean; submitLabel?: string; fields?: string[] }
  recordLockReason?: string
  identityOptions?: UseDrawerIdentityOptions   // override justificado (spec §4.1)
  isLoading?: boolean
  error?: unknown
  children: React.ReactNode | ((ctx: EntityDrawerContext) => React.ReactNode)
}

// EntityDrawer.Tabs
interface EntityDrawerTab extends DrawerLayoutTab { form?: boolean }
summaryTab(content: React.ReactNode): EntityDrawerTab   // { value: "resumen", label: "Resumen" }
relationsTab(label: string, id: number | null | undefined): EntityDrawerTab  // { value: "relaciones", hidden: !id }
```

`entityDrawerPresets.ts` exporta `ENTITY_DRAWER_PRESETS: Record<EntityDrawerArchetype, { side: "left" | "bottom"; size: (s?: FormComplexity, hasRecord?: boolean) => string; rail: boolean; footer: boolean }>`, con los valores de la tabla del spec §4.2. Para `catalog`, el `size` por defecto es `"simple"`; para `master`, `formDrawerWidth("master", hasRecord)`; para `ledger`, `"75vh"`.

- [ ] **Step 1: Escribir las pruebas que fallan**

Mocks: `@/contexts/AuthContext` (con `can` configurable) y `@/features/comments` (`EntitySidebar` → `<div>Comentarios</div>`). Casos, cada uno un `it`:

1. `catalog` sin `record`: título «Nueva Bodega»; no hay `Comentarios` ni el botón «Acciones»; el pie tiene «Crear Bodega» con `type="submit"` y `form="warehouse-form"`.
2. `catalog` con `record` sin lock y con `can` verdadero: el input hijo está habilitado, se ve `Comentarios` y el pie dice «Guardar cambios».
3. `can` falso: se ve el texto «No tienes permiso para editar bodega», el input está deshabilitado, no hay pie y `Comentarios` sigue habilitado.
4. Lock con `mutable_fields: ["notes"]` y `form.fields: ["name","notes"]`: el aviso muestra el motivo, `ctx.isFieldEditable("notes")` es `true` y `("name")` es `false`, y el pie tiene «Guardar cambios».
5. Lock con `mutable_fields: ["notes"]` y `form.fields: ["name"]`: no hay pie (Review Focus 4).
6. `recordPending: true`: el input está deshabilitado, el submit está deshabilitado y no hay aviso (Review Focus 1).
7. `actions` con una acción `destructive` y una normal: al abrir el ⋮, el orden es normal → destructiva (delegado a `DocumentActionsMenu`; basta con verificar que se renderiza el botón «Acciones»).
8. `ledger`: no hay `Comentarios` ni pie.
9. `EntityDrawer.Tabs` en vista: el input de la pestaña con `form: true` está deshabilitado, y un botón dentro de una pestaña sin `form` sigue habilitado.
10. `isLoading` → `SkeletonShell` con `aria-label` «Cargando bodega»; `error` → texto de error en línea.

- [ ] **Step 2: Correr y verificar que fallan**

Run: `npx vitest run features/_shared/drawer/__tests__/EntityDrawer.test.tsx`
Expected: FAIL (módulo inexistente)

- [ ] **Step 3: Implementar `entityDrawerPresets.ts`**

- [ ] **Step 4: Implementar `EntityDrawer`**

Compone `Drawer` (lado y tamaño del preset, `fillContent`, `contentClassName="p-0"`, icono, título y subtítulo de `useDrawerIdentity(label, mode, record, identityOptions)`, sin `mode` prop).

- `headerActions`: `StatusBadge` si viene `status`, y `DocumentActionsMenu` si hay `actions`, `primaryAction` u `output`.
- Debajo de la cabecera, el `Banner tone="warning" live="none"` con `lockReason` si existe.
- `DrawerLayout` con `rightRail={<EntitySidebar entityId={record.id} entityType={model del label} />}` cuando el preset tiene riel y hay `record?.id`, más `rightRailCollapsible` y `rightRailStorageKey={`erpgrafico.drawer.sidebar.${label}`}`.
- El área de trabajo va deshabilitada (`contentDisabled`) cuando `readOnly && editableFields.length === 0`. Cuando hay `editableFields`, la deshabilitación queda en manos del formulario vía `ctx.isFieldEditable`.
- Pie: `FormFooter` con `CancelButton` + `SubmitButton form={form.id} loading={form.pending} disabled={pending}` cuando `form` existe, el preset tiene pie y (`!readOnly` o `form.fields` tiene intersección con `editableFields`) o `pending`.
- Texto del submit: `form.submitLabel ?? (mode === "create" ? `Crear ${title}` : "Guardar cambios")`.

- [ ] **Step 5: Implementar `EntityDrawerTabs`**

`EntityDrawer.Tabs` toma el contexto del marco (React context interno de `EntityDrawer`). En vista envuelve en `<fieldset disabled>` solo el `content` de las pestañas con `form: true` y le pasa a `DrawerLayout` `contentDisabled={false}`. `relationsTab` renderiza `DocumentRelationsTab` con `noPadding: true`.

- [ ] **Step 6: Correr las pruebas, el type-check y el lint**

Run: `npx vitest run features/_shared/drawer && npm run type-check && npm run lint`
Expected: PASS / sin errores

- [ ] **Step 7: Commit**

```bash
git add frontend/features/_shared
git commit -m "feat(drawer): marco EntityDrawer con arquetipos (ADR-0170)"
```

---

### Task 5: Carga del registro y piloto `WarehouseDrawer` (fase 3a)

**Files:**
- Create: `frontend/features/_shared/drawer/useEntityRecord.ts`
- Modify: `frontend/hooks/useRecordById.ts` (opción `placeholderData`)
- Modify: `frontend/lib/entity-drawers.tsx` (`RecordDrawer` con `refetch`; entrada `inventory.warehouse`)
- Modify: `frontend/features/inventory/components/WarehouseDrawer.tsx` (reescritura sobre `EntityDrawer`)
- Create: `frontend/features/inventory/components/warehouse/schema.ts` (mover `warehouseSchema`, invariante 9)
- Modify: `frontend/features/inventory/components/WarehouseClientView.tsx` (sin cambios de props salvo quitar las que se eliminen)
- Test: `frontend/lib/__tests__/entity-drawers.record.test.tsx`, `frontend/features/inventory/components/__tests__/WarehouseDrawer.test.tsx`

**Interfaces:**
- Consumes: `EntityDrawer` (Task 4); `useWarehouseMutations().saveWarehouse` y `archiveWarehouse` de `useWarehouses()` (existentes).
- Produces:
  - `useRecordById<T>(endpoint, id, opts?: { placeholderData?: T })` → `{ record, isLoading, isError, isPlaceholderData }`
  - `useEntityRecord<T>(endpoint: string, id: number | null, placeholder?: T): { record: T | null; pending: boolean; isError: boolean }`
  - `RecordDrawer` con la prop `refetch?: boolean` y `children: (record: T, pending: boolean) => ReactNode`
  - `WarehouseDrawerProps = { open: boolean; onOpenChange: (open: boolean) => void; initialData?: WarehouseInitialData; recordPending?: boolean; onSuccess?: () => void }`. Se eliminan `mode`, `inline` y `onLoadingChange`; antes de quitarlos, verificar con `grep -rn "WarehouseDrawer" frontend` que no tienen consumidores.

- [ ] **Step 1: Escribir las pruebas que fallan**

En `entity-drawers.record.test.tsx`:
- `inventory.warehouse` con `data` llama a `useRecordById("/inventory/warehouses", 5, { placeholderData: data })`, es decir, siempre pide el detalle.
- Pasa `recordPending: true` al stub mientras `isPlaceholderData` es verdadero.
- Las demás entradas de `it.each` mantienen su comportamiento actual (solo id sin data).

En `WarehouseDrawer.test.tsx` (mockear `useWarehouseMutations`, `useWarehouses`, `AuthContext`, `@/features/comments`):
- Creación sin `initialData`: título «Nueva Bodega», pie «Crear Bodega» y sin ⋮ (Review Focus 5).
- Con `initialData` activo: el ⋮ contiene «Archivar», marcada como destructiva.
- Con `is_active: false`: contiene «Restaurar», no destructiva.
- Envío válido: llama a `saveWarehouse` con `{ id, payload: { name, code, address } }` y cierra el drawer.
- Sin permiso: inputs deshabilitados y aviso «No tienes permiso para editar bodega».

- [ ] **Step 2: Correr y verificar que fallan**

Run: `npx vitest run lib/__tests__/entity-drawers.record.test.tsx features/inventory/components/__tests__/WarehouseDrawer.test.tsx`
Expected: FAIL

- [ ] **Step 3: Implementar `placeholderData` en `useRecordById` y `useEntityRecord`**

`useEntityRecord` devuelve `pending = !!id && (isLoading || isPlaceholderData)`.

- [ ] **Step 4: `RecordDrawer refetch` y la entrada `inventory.warehouse`**

Con `refetch`, usa `useEntityRecord(endpoint, id, data)` y llama `children(record, pending)`. Sin `refetch`, mantiene el comportamiento actual. La entrada de Bodega pasa `refetch` y `recordPending={pending}`.

- [ ] **Step 5: Reescribir `WarehouseDrawer`**

`<EntityDrawer archetype="catalog" size="simple" label="inventory.warehouse" record={initialData} recordPending={recordPending} actions={…} form={{ id: "warehouse-form", pending: saveWarehouse.isPending, fields: ["name","code","address"] }}>`. Como hijo, un `<form>` con una `Section title="General"` y los tres `LabeledInput` actuales (etiquetas «Nombre», «Código interno», «Dirección»). El `fieldset`, el ancho, el título, el pie y el riel los pone el marco.

La acción «Archivar»/«Restaurar» llama a `archiveWarehouse({ id, is_active: !is_active })`, con `destructive: is_active` y confirmación vía `useConfirmAction` + `ActionConfirmModal`, igual que en `WarehouseClientView`.

- [ ] **Step 6: Correr las pruebas, el type-check y el lint**

Run: `npx vitest run lib/__tests__ features/inventory features/_shared && npm run type-check && npm run lint`
Expected: PASS / sin errores

- [ ] **Step 7: Commit**

```bash
git add frontend
git commit -m "feat(inventory): bodega sobre EntityDrawer, arquetipo catálogo (ADR-0170)"
```

---

### Task 6: Piloto `UoMDrawer` con campos congelados (fase 3b)

**Files:**
- Modify: `frontend/features/inventory/components/UoMDrawer.tsx`
- Modify: `frontend/lib/entity-drawers.tsx` (entrada `inventory.uom` con `refetch`)
- Test: `frontend/features/inventory/components/__tests__/UoMDrawer.test.tsx` (crear si no existe)

**Interfaces:**
- Consumes: `EntityDrawer`, `RecordDrawer refetch` (Tasks 4–5); `frozenFieldsOf`, `FROZEN_FIELD_HINT` (existentes).
- Produces: `UoMDrawerProps = { open: boolean; onOpenChange: (open: boolean) => void; initialData?: Partial<UoM>; recordPending?: boolean; onSuccess?: () => void }`, sin `mode`.

- [ ] **Step 1: Escribir las pruebas que fallan**

- Con `frozen_fields: ["ratio","category","uom_type"]` y en edición: «Nombre» habilitado; ratio, categoría y tipo deshabilitados; aparece el hint `FROZEN_FIELD_HINT`.
- En creación: pie «Crear Unidad de Medida», sin riel.
- El subtítulo sale del registry (sin el `overrideSubtitle` «Modifique los parámetros…»).
- Con detalle pendiente: submit deshabilitado.

- [ ] **Step 2: Correr y verificar que fallan**

Run: `npx vitest run features/inventory/components/__tests__/UoMDrawer.test.tsx`
Expected: FAIL

- [ ] **Step 3: Reescribir `UoMDrawer` sobre `EntityDrawer archetype="catalog" size="simple"`**

Se mantienen el formulario, el `UoMCategoryDrawer` anidado y la lógica de `frozen`. Se quitan `Drawer`, `FormSplitLayout`, `useDrawerMode`, el `fieldset`, `formDrawerWidth` y `overrideSubtitle`. Las secciones pasan a `Section`. `form={{ id: "uom-form", pending: isSaving, fields: [...campos del schema] }}`.

- [ ] **Step 4: Actualizar la entrada `inventory.uom` en `entity-drawers.tsx` (con `refetch`) y su caso en `entity-drawers.record.test.tsx`**

- [ ] **Step 5: Correr las pruebas, el type-check y el lint**

Run: `npx vitest run features/inventory lib/__tests__ && npm run type-check && npm run lint`
Expected: PASS / sin errores

- [ ] **Step 6: Commit**

```bash
git add frontend
git commit -m "feat(inventory): unidad de medida sobre EntityDrawer (ADR-0170)"
```

---

### Task 7: Verificación del piloto y PR

**Files:** ninguno nuevo.

- [ ] **Step 1: Suites completas afectadas**

Run (frontend): `npx vitest run && npm run type-check && npm run lint`
Run (backend): `… -m pytest core inventory -q`
Expected: todo en verde. Si algo falla, se registra con su salida y no se avanza.

- [ ] **Step 2: Servidor de desarrollo**

Verificar que `mutagen sync list` muestra `erpgrafico-sync … Connected: Yes`. Mutagen sincroniza el checkout principal, no el worktree: para probar en el server hay que hacer checkout de la rama en el checkout principal, **solo con el visto bueno del usuario** (comparte ese checkout), o pedirle que lo haga.

- [ ] **Step 3: Revisión del usuario en el navegador (puerta de la fase 3)**

Casos a recorrer en `http://192.168.1.86:3000`, con capturas:

| Ruta | Qué revisar |
|---|---|
| `/inventory/operations/warehouses` | Crear bodega; abrir una existente; ⋮ → Archivar |
| `/inventory/products/uoms/units` | Abrir una UoM usada en movimientos: campos congelados con su hint |
| Cualquiera de las dos | Abrir con un usuario sin `change_*`: aviso y campos deshabilitados, comentarios activos |

- [ ] **Step 4: Push y PR contra `master`**

```bash
git push
gh pr create --base master --title "ADR-0170: marco EntityDrawer + piloto catálogo (bodega, UoM)" --body "…"
```

El cuerpo enumera las fases cubiertas (0–3), lo pendiente (fases 4–8) y la desviación de ubicación (`features/_shared/drawer`). Termina con la línea de atribución de Claude Code.

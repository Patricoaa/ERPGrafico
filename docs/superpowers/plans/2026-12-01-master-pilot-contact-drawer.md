# Piloto `master`: ContactDrawer sobre EntityDrawer — plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** `ContactDrawer` pasa al marco `EntityDrawer` con arquetipo `master` (fase 5 de ADR-0170), con las mismas acciones que la fila (ADR-0171), y deja de recibir `mode=`.

**Architecture:** `EntityDrawer archetype="master"` + `EntityDrawer.Tabs` (Perfil con `form: true` y `forceMount`; Cliente, Proveedor, Relacionado, Crédito y Relaciones sin `form`, así quedan navegables en vista). Se abre por id con `RecordDrawer … refetch` (el detalle trae `edit_lock`). Archivar vive en `useContactRecordActions`, compartido por la fila y el ⋮.

**Tech Stack:** Next.js 16, react-hook-form + Zod, TanStack Query, Django/DRF.

**Spec:** `docs/superpowers/specs/2026-12-01-entity-drawer-archetypes-design.md` (§4.2 fila `master`, §4.6, §4.7 fase 5). Contrato: `docs/20-contracts/component-entity-drawer.md`. Receta: plan `2026-12-01-record-actions-and-catalog-migration.md`.

## Global Constraints
- Cero `any`; tokens semánticos; hooks de feature para `useQuery`/`useMutation`; barrels.
- Sin `useDrawerMode` ni `mode=` en el drawer ni en sus llamadores.
- Un PR por fase, contra `master`, sin apilar: esta rama sale de #420 y el PR se abre cuando #420 esté mergeado y la rama rebasada.
- Vitest: `source ~/.nvm/nvm.sh && nvm use 24`, `npx vitest run --project '!storybook' --maxWorkers=3`. Pytest: `DEBUG=1 CACHE_BACKEND=locmem CHANNEL_BACKEND=locmem <repo>/backend/venv/bin/python -m pytest` desde `backend/`.

## Review Focus
- Contacto por defecto (cliente/proveedor): el diálogo de reemplazo sigue apareciendo y guardar tras confirmar cierra el drawer.
- RUT duplicado: el error del servidor sigue saliendo bajo el campo `tax_id`.
- Creación desde los selectores (`boundary="screen"` con overlay): el drawer cubre la pantalla y sigue creando.
- Contacto sin permiso `contacts.change_contact`: vista con aviso, pestañas de historial navegables.
- Archivar un contacto por defecto: la acción no aparece (igual que en la fila).

### Task 1: Backend `edit_lock` en el detalle de contacto
**Files:** Modify `backend/contacts/serializers.py` (`ContactSerializer`); Test `backend/core/tests/test_edit_lock.py`.
**Interfaces:** Produces: `GET /contacts/{id}/` incluye `edit_lock`.
- [ ] Test (patrón del test de catálogo existente): `GET /contacts/<id>/` trae `edit_lock` con `locked: false`; la lista no lo trae.
- [ ] Ver que falla; agregar `EditLockDetailMixin` a `ContactSerializer`; ver que pasa.

### Task 2: Acciones de registro del contacto
**Files:** Modify `features/contacts/contactActions.tsx`, `features/contacts/hooks/useContacts.ts` (archive invalida detalles con `invalidateRecordDetails(queryClient, "/contacts")`), `features/contacts/components/ContactsClientView.tsx`, su test; Create `features/contacts/hooks/useContactRecordActions.tsx`, `features/contacts/hooks/__tests__/useContacts.detail.test.tsx`.
**Interfaces:** Produces: `type ContactRecord = Pick<Contact, "id"|"name"|"is_active"|"is_default_customer"|"is_default_vendor">`; `useContactRecordActions(): { ctx: ContactActionsCtx; dialogs: ReactNode }`; `ContactActionsCtx = { onEdit(contact: ContactRecord): void; onArchive(contact: ContactRecord): void }`.
- [ ] Test: `archiveContact` invalida el detalle `["/contacts", "<id>"]` (RED→GREEN).
- [ ] `contactActions` tipado sobre `ContactRecord`; hook con `useArchiveRecordAction` (label `contacts.contact`, `toggle` → `archiveContact`), `onEdit` → `openEntity("contacts.contact", c.id)`.
- [ ] `ContactsClientView`: `useRecordActions(contactActions, ctx, "contacts.contact")`, `actions={rowActions.forCollection}`, `{recordActions.dialogs}`; se retiran `archiveTarget`, `confirmArchive` y el `ActionConfirmModal` local. Actualizar su test.

### Task 3: Extraer lo que el drawer arrastra
**Files:** Create `features/contacts/components/contact/schema.ts` (`contactSchema`, `ContactFormValues`, `CONTACT_FORM_FIELDS`, `contactDefaults()`, `contactToFormValues(c)`), `contact/InsightsTable.tsx`, `contact/CreditLedgerTable.tsx` (cuerpos movidos tal cual de `ContactDrawer.tsx`).
- [ ] Mover sin cambiar comportamiento; los tests existentes siguen verdes.

### Task 4: `EntityDrawer` acepta `showOverlay`
**Files:** Modify `features/_shared/drawer/EntityDrawer.tsx`, `docs/20-contracts/component-entity-drawer.md` §4; Test `features/_shared/drawer/__tests__/EntityDrawer.test.tsx`.
**Interfaces:** Produces: `EntityDrawerProps.showOverlay?: boolean`, pasada a `Drawer`.
- [ ] Test: con `boundary="screen"` y `showOverlay`, el overlay se renderiza (RED→GREEN).

### Task 5: Reescribir `ContactDrawer`
**Files:** Modify `features/contacts/components/ContactDrawer.tsx`; Create `features/contacts/components/__tests__/ContactDrawer.test.tsx`.
**Interfaces:** Produces: `ContactDrawerProps = { open; onOpenChange; contact?: Contact | null; recordPending?: boolean; onSuccess?: (c?: Contact) => void; boundary?; showOverlay? }` (sin `mode`).
- [ ] Tests: creación → «Nuevo Contacto», pie «Crear Contacto», sin pestañas de historial con datos; con registro → «Guardar cambios» y ⋮ ofrece Archivar (y no ofrece Editar); sin permiso → aviso y campos deshabilitados pero las pestañas de historial se pueden abrir; diálogo de reemplazo del cliente por defecto; RUT duplicado bajo `tax_id`; archivar oculto si es cliente/proveedor por defecto.
- [ ] Implementar: `EntityDrawer archetype="master" label="contacts.contact" size="complex"`, `form={{ id: "contact-form", pending, fields: CONTACT_FORM_FIELDS }}`, pestañas con `form: true, forceMount: true` en Perfil, `relationsTab` solo para socios, ledger de crédito cargado solo con la pestaña activa (pestañas controladas), `useInitializeDrawerForm` con `recordPending`, `actions={forDrawer(contact)}`, `{recordActions.dialogs}`.

### Task 6: Llamadores y registro
**Files:** Modify `lib/entity-drawers.tsx` (entrada `contacts.contact` con `RecordDrawer endpoint="/contacts" refetch`), `components/selectors/AdvancedContactSelector.tsx`, `components/shared/ContactSelector/ContactCardGrid.tsx`, `features/settings/components/CompanySettingsView.tsx`, `lib/__tests__/entity-drawers.record.test.tsx` (añadir `["contacts.contact", "/contacts"]` al `it.each` de ADR-0170).
- [ ] Quitar `mode="create"`; verificar con grep que ningún llamador de `ContactDrawer` pasa `mode=`.

### Task 7: Cierre
- [ ] Documentar en `component-entity-drawer.md` el piloto `master` (receta de pestañas + `forceMount`); ADR-0170 estado fase 5.
- [ ] `type-check`, `lint`, vitest completo, pytest `contacts` y `core/tests/test_edit_lock.py`.
- [ ] Revisión final del diff por un revisor nuevo; un pase de arreglos; commit y push de la rama (sin PR hasta que #420 se mergee).

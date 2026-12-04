# Section.Row en configuración global: base + Empresa — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Preparar `Section.Row` para controles anchos y migrar «Configuración global → Empresa» como piloto.

**Architecture:** Prop opcional en `Section.Row` que apila título y control con container query; `CompanySettingsView` pasa a `Section` + `Section.Row` sin tocar hooks, esquema ni autosave.

**Tech Stack:** Next.js 16, react-hook-form + Zod, Tailwind 4 (container queries), Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-04-settings-section-rows-design.md` (fases 0 y 1; las fases 2 y 3 se planifican tras revisar el piloto).

## Global Constraints

- Rama `feat/settings-global-section-rows`; verificarla antes de cada commit.
- Sin cambios en API, `CompanySettingsView.schema.ts`, `useCompanySettings` ni autosave.
- Componentes compartidos solo por barrel `@/components/shared`; usar `Section.Row`, nunca `SectionRow` directo.
- Cero `any`; sin colores Tailwind crudos.
- Comandos desde `frontend/`.

## Review Focus

1. Contacto vinculado que no está en la lista cargada: la vista no se rompe, los 5 campos siguen ocultos y «Sincronizar» sigue disponible (test en Task 2).
2. Falla `getContact` al elegir contacto: sin toast; al pulsar «Sincronizar», toast de error (test en Task 2).
3. Al desvincular quedan razón social y RUT vacíos: las 5 filas aparecen y, si hay error de validación, se ve en su fila (test en Task 2).
4. Nombre de contacto muy largo: el select trunca y no empuja los botones (revisión en navegador, Task 3).
5. Sin logo: no hay acción «Eliminar logo» y sí «Subir logo» (test en Task 3).

---

### Task 1: Control ancho apilable en `Section.Row` + contrato

**Files:**
- Modify: `frontend/components/shared/Section/SectionRow.tsx`
- Modify: `frontend/components/shared/Section/Section.test.tsx`
- Modify: `docs/20-contracts/component-section.md`
- Create: `docs/10-architecture/adr/0174-ajustes-en-section-row.md`; add its row to `docs/10-architecture/adr/README.md`
- Include in commit: `frontend/components/selectors/AccountSelector.tsx` (prop `ariaLabel`, already in the working tree)

**Interfaces:**
- Produces: `SectionRowProps.stackControl?: boolean` (default `false`). When true, title/description sit above the control while the row is narrower than `@md` (28rem), side by side from there on.

- [ ] **Step 1: Failing tests** in `Section.test.tsx`

```tsx
it("stackControl apila título y control en filas angostas", () => {
    render(<Section><Section.Row stackControl title="Sitio web" control={<input aria-label="Sitio web" />} /></Section>)
    const row = screen.getByRole("listitem")
    expect(row).toHaveClass("@container")
    expect(row.firstElementChild).toHaveClass("flex-wrap", "@md:flex-nowrap")
})

it("sin stackControl la fila no cambia", () => {
    render(<Section><Section.Row title="Activo" control={<input aria-label="Activo" />} /></Section>)
    const row = screen.getByRole("listitem")
    expect(row).not.toHaveClass("@container")
    expect(row.firstElementChild).not.toHaveClass("flex-wrap")
})
```

- [ ] **Step 2:** `npx vitest run components/shared/Section` → FAIL on the first test.
- [ ] **Step 3:** Implement `stackControl` in `SectionRow`. Classes when true: `li` `@container`; inner div `flex-wrap @md:flex-nowrap`; text block `basis-full @md:basis-0`; control wrapper `w-full @md:w-auto`. `stat`/`total` ignore it.
- [ ] **Step 4:** Same command → PASS.
- [ ] **Step 5:** Docs. In the contract, add `stackControl?` to the props list and replace the rule «Formularios con inputs…» with: «**Ajustes** (clave–valor con autosave): `Section.Row` con `control`; si el control es ancho, `stackControl`. **Formularios** de alta o edición: `Section.Header` + formulario propio.» Bump `last_review`. ADR-0174 records that same decision (`status: Proposed`).
- [ ] **Step 6:** `npm run type-check` (the only errors allowed are those of the broken `CompanySettingsView.tsx`).
- [ ] **Step 7:** Commit only the files of this task: `feat(shared): Section.Row apila controles anchos (ADR-0174)`.

### Task 2: Empresa · General

**Files:**
- Modify: `frontend/features/settings/components/CompanySettingsView.tsx` — first `git restore` it to HEAD (discards the broken draft; approved in the spec conversation)
- Create: `frontend/features/settings/components/__tests__/CompanySettingsView.test.tsx`

**Interfaces:**
- Consumes: `stackControl` (Task 1). `CompanySettingsView({ activeTab }: { activeTab: string })` keeps its signature.

Layout:

| Section | Row title (= control `aria-label`) | Description |
|---|---|---|
| «Datos de la empresa» | Contacto vinculado | linked: «Los datos legales están sincronizados desde el contacto vinculado.» / unlinked: «Vincule un contacto para sincronizar razón social, RUT y dirección.» |
| | Razón social* | Tal como aparece en documentos legales. |
| | RUT* | Formato 12.345.678-9. |
| | Dirección* (`Textarea`, 3 rows) | Calle, número, comuna y ciudad. |
| | Email de contacto* (`type="email"`) | Aparece en los documentos. |
| | Teléfono* | Número de contacto de la empresa. |
| «Información comercial» | Nombre de fantasía | Nombre corto que muestra la aplicación. |
| | Giro / actividad | Giro comercial registrado. |
| | Sitio web | Dirección web de la empresa. |

\* rendered only when no contact is linked.

- Every row uses `stackControl`; each shows its `fieldState.error?.message` with `role="alert"` and `aria-invalid` on the control, as `SalesSettingsView` does.
- Contact row control: shared `Select` (options «Sin contacto vinculado» and `` `${c.name} (${c.tax_id})` ``) + «Editar ficha de contacto» (only when linked) + «Sincronizar datos» button (disabled when unlinked or syncing). Keep the current `onChange` logic exactly: sync on select, clear the 5 fields with `shouldDirty` on unlink.
- RUT keeps `formatRUT` and `font-mono`. `ContactDrawer` block stays as is.

- [ ] **Step 1: Failing tests.** Mocks, following `TreasurySettingsView.test.tsx`: `@/features/settings` (`useCompanySettings` → hoisted `state.settings`), `@/features/contacts` (`contactsApi.getContacts/getContact`, `useContact`, default drawer → `null`), `@/hooks/useAutoSaveForm`, `@/hooks/useUnsavedChangesGuard`, `sonner`, and `@/components/ui/select` as a native `<select>` (`SelectTrigger` renders nothing and forwards its `aria-label`). `SYNCED = ["Razón social", "RUT", "Dirección", "Email de contacto", "Teléfono"]`; contact `{ id: 7, name: "Gráfica SpA", tax_id: "76.543.210-8", email: "a@b.cl", phone: "123", address: "Calle 1" }`.

```tsx
it("sin contacto muestra las dos secciones y los 8 campos", …)
//  headings "Datos de la empresa", "Información comercial"; getByRole("textbox",{name}) for SYNCED + "Nombre de fantasía", "Giro / actividad", "Sitio web"
it("con contacto oculta los 5 campos sincronizados y deja los comerciales", …)
//  settings.contact = 7: queryByRole(textbox, SYNCED[i]) null; "Sitio web" present
it("elegir un contacto lo consulta sin toast", …)
//  select "7": expect(getContact).toHaveBeenCalledWith(7); toast.success not called
it("desvincular muestra los 5 campos vacíos", …)
//  from linked, select "none": each SYNCED textbox has value ""
it("formatea el RUT al escribir", …)
//  type "765432108" → value "76.543.210-8"
it("contacto vinculado fuera de la lista no rompe la vista", …)
//  contact = 99, list [7]: SYNCED hidden, button "Sincronizar datos" enabled
it("si falla la consulta, solo la sincronización manual muestra error", …)
//  getContact rejects: select "7" → toast.error not called; click "Sincronizar datos" → toast.error("Error al sincronizar datos")
it("muestra el error de validación en su fila", …)
//  unlinked: type "no-es-email" in "Email de contacto" and trigger validation (blur; if the form mode does not validate on blur, assert via a resolver-driven submit) → alert "Email inválido"
```

- [ ] **Step 2:** `npx vitest run features/settings/components/__tests__/CompanySettingsView.test.tsx` → FAIL (no headings yet).
- [ ] **Step 3:** Rewrite the `general` `TabsContent` per the layout above.
- [ ] **Step 4:** Same command → PASS.
- [ ] **Step 5:** Commit: `refactor(settings): Empresa · General en Section.Row`.

### Task 3: Empresa · Identidad visual + cierre

**Files:**
- Modify: `frontend/features/settings/components/CompanySettingsView.tsx`
- Modify: its test file
- Modify: `frontend/lib/__tests__/form-surfaces.baseline.json`

Layout:

| Section | Row | Detail |
|---|---|---|
| «Logo» («Imagen de la empresa en la aplicación y los documentos.») | Logo de la empresa — «PNG con fondo transparente, proporciones equilibradas.» | `leading`: 40px thumbnail (`next/image`), spinner while uploading, `Upload` icon if none. `actions`: button «Subir logo» / «Cambiar»; `DataCell.Action` «Eliminar logo» only with logo. Hidden file input stays. |
| | URL externa — «Alternativa al archivo subido.» (`stackControl`) | `Input` for `logo_url`, placeholder `https://...` |
| «Color de marca» | Color corporativo — «Lo usa la plantilla Corporativa de los documentos impresos. Vacío: azul por defecto.» (`stackControl`) | native color input (`aria-label="Elegir color de marca"`, fallback `#1d4ed8` as today) + hex `Input` (`aria-label="Color de marca (hexadecimal)"`, `maxLength={7}`), error below |

- [ ] **Step 1: Failing tests**

```tsx
it("sin logo ofrece subirlo y no eliminarlo", …)
//  button "Subir logo" present; queryByRole("button",{name:"Eliminar logo"}) null
it("con logo permite cambiarlo y eliminarlo", …)
//  settings.logo = "/media/x.png": click "Eliminar logo" → updateSettings({ logo: null, logo_url: "" })
it("identidad visual muestra URL y color", …)
//  textboxes "URL externa", "Color de marca (hexadecimal)"
```

- [ ] **Step 2:** Run the test file → FAIL.
- [ ] **Step 3:** Rewrite the `branding` `TabsContent`; remove now-unused imports (`Labeled*`, `FormStack`, icons, `cn`).
- [ ] **Step 4:** Run the test file → PASS.
- [ ] **Step 5:** `FORM_SURFACES_BASELINE=1 npx vitest run lib/__tests__/form-surfaces.contract.test.ts`; `git diff` of the baseline must only remove the `CompanySettingsView.tsx` key.
- [ ] **Step 6:** `npm run type-check && npm run lint && npx vitest run lib/__tests__ features/settings components/shared/Section` → all pass.
- [ ] **Step 7:** Commit: `refactor(settings): Empresa · Identidad visual en Section.Row`.
- [ ] **Step 8:** Browser review (dev server, after confirming `mutagen sync list` is connected): both tabs, with and without contact, long contact name, wide and narrow window, light/dark. **Stop here** until the user approves the pilot.

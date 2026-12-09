# Integraciones (API keys en Configuración Global) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reunir SimpleAPI y TUU en Configuración Global → Integraciones, con las API keys de TUU administradas ahí.

**Architecture:** La key TUU sigue cifrada en `PaymentTerminalProvider`; asociar y reemplazar usan el `PATCH` existente y quitar usa una acción nueva. Las vistas de ajustes viven en `features/settings` y se montan en el modal global y en rutas `/settings/integrations/*`. El bloque Cuadre pasa a su propia vista en la configuración de Contabilidad.

**Tech Stack:** Django 5 + DRF · Next.js 16, TypeScript, TanStack Query, react-hook-form + Zod, vitest.

**Spec:** `docs/superpowers/specs/2026-12-08-integraciones-api-keys-design.md` (maqueta junto a ella)

## Global Constraints

- Rama `feat/settings-integraciones`, en este worktree; verificar con `git branch --show-current` antes de cada commit.
- Textos exactos: grupo `Integraciones`; entradas `SimpleAPI` y `TUU`; sección contable `Cuadre`.
- Texto del modelo TUU: «Una API key por cuenta TUU; sirve para todos sus terminales.»
- La API key es de solo escritura: nunca se precarga ni se devuelve.
- No cambian cifrado, sincronización TUU, importación RCV ni permisos.
- Invariantes de `AGENTS.md` (I1, I2, I3, I5, I6, I9, I13 en particular).
- Frontend en `frontend/` con Node 24 (`nvm use 24`); falta `node_modules` en el worktree: `npm ci` antes de empezar.
- Backend desde `backend/`: `DEBUG=1 CACHE_BACKEND=locmem CHANNEL_BACKEND=locmem /home/pato/Nextcloud/Pato/Aplicaciones/ERPGrafico/backend/venv/bin/python -m pytest …` (abajo `$PYTEST`).
- Los commits terminan con `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Proveedores aún cargando o con error: no aparece «No hay proveedores», sino skeleton o error con reintento (Task 3).
2. Editar un proveedor desde un drawer abierto antes de asociarle la key no lo devuelve a `MANUAL` (Task 6).
3. «Ir a la configuración» del Cuadre abre la ventana estando ya en Contabilidad, y vuelve a abrirla tras cerrarla (Task 4).
4. Key repetida en otro proveedor: el mensaje queda en el campo y el modal no se cierra (Task 3).
5. Usuario sin `treasury.change_paymentterminalprovider`: ve el estado, sin asociar, reemplazar ni quitar (Task 3).

---

### Task 1: Acción para quitar la key (backend)

**Files:**
- Modify: `backend/treasury/views.py` (`PaymentTerminalProviderViewSet`)
- Test: `backend/treasury/tests/test_terminal_provider_api_key.py`
- Create: `docs/10-architecture/adr/0198-integraciones-en-configuracion-global.md`
- Modify: `docs/10-architecture/adr/README.md`, `docs/20-contracts/api-contracts.md` (~línea 861)

**Interfaces:**
- Produces: `DELETE /api/treasury/terminal-providers/{id}/api-key/` → 200 con el proveedor serializado (`has_api_key: false`).

- [ ] **Step 1: Tests que fallan** (en el archivo existente, con sus helpers `client`, `_tuu`, `URL`, `KEY`)

```python
def test_remove_api_key_keeps_type_and_stops_sync(client):
    mine = _tuu(KEY)
    resp = client.delete(f"{URL}{mine.pk}/api-key/")
    assert resp.status_code == 200
    assert resp.json()["has_api_key"] is False
    mine.refresh_from_db()
    assert mine.get_api_key() == ""
    assert mine.provider_type == "TUU"
    assert mine not in eligible_providers()  # from treasury.terminal_sync_service

def test_remove_api_key_without_key_is_ok(client):
    mine = _tuu()
    assert client.delete(f"{URL}{mine.pk}/api-key/").status_code == 200
```

Y `test_remove_api_key_requires_change_permission`: un usuario no superusuario sin permisos recibe 403 y la key sigue; con `treasury.change_paymentterminalprovider` recibe 200.

- [ ] **Step 2:** `$PYTEST treasury/tests/test_terminal_provider_api_key.py` → los nuevos fallan con 404.
- [ ] **Step 3: Implementar** en el viewset: `action_permissions = {"remove_api_key": "treasury.change_paymentterminalprovider"}` y `@action(detail=True, methods=["delete"], url_path="api-key") def remove_api_key(self, request, pk=None)`, que llama `set_api_key("")` y guarda.
- [ ] **Step 4:** `$PYTEST treasury/tests/test_terminal_provider_api_key.py core/tests/test_action_permissions.py core/tests/test_business_action_permissions.py` → PASS.
- [ ] **Step 5: ADR-0198** (0197 está tomado por el PR #594): Integraciones centralizadas, key en el proveedor, quitar conserva el tipo, retiro del modal de Tesorería, alternativa de tabla propia descartada. Agregar fila al índice y la ruta a `api-contracts.md`.
- [ ] **Step 6: Commit** `feat(treasury): acción para quitar la API key de un proveedor de terminal` (incluye spec, maqueta y este plan).

### Task 2: Datos de TUU en el frontend

**Files:**
- Modify: `frontend/features/treasury/api/treasuryApi.ts`, `hooks/useTerminalProviders.ts`, `index.ts`
- Create: `frontend/features/treasury/entity-view/terminalProviderApiKey.entity.ts` (patrón: `features/accounting/entity-view/rcvApiKey.entity.ts`)
- Create: `frontend/features/settings/components/tuuProviders.ts`
- Test: `frontend/features/settings/components/tuuProviders.test.ts`

**Interfaces:**
- Consumes: la ruta de Task 1.
- Produces:
  - `treasuryApi.removeTerminalProviderApiKey(id: number): Promise<PaymentTerminalProvider>`
  - `useTerminalProviders().removeProviderApiKey(id)` (mismo patrón de invalidación; toast «API key quitada»)
  - Barrel treasury: `terminalProviderApiKeyEntity`, `terminalProviderApiKeyViews`; columnas `name` (rótulo «Proveedor») y `apiKey` (estado: «Configurada» success / «Sin API key» neutral)
  - `type TuuSetupState = "no-providers" | "no-key" | "ready"`
  - `tuuSetupState(providers: PaymentTerminalProvider[]): TuuSetupState`
  - `tuuListedProviders(providers)`: activos con tipo `TUU`
  - `tuuAssignableProviders(providers)`: activos, sin key, tipo `MANUAL` o `TUU`

- [ ] **Step 1: Test que falla**

```ts
// p(over) construye un proveedor activo MANUAL sin key
expect(tuuSetupState([])).toBe("no-providers")
expect(tuuSetupState([p({ is_active: false })])).toBe("no-providers")
expect(tuuSetupState([p({})])).toBe("no-key")
expect(tuuSetupState([p({ provider_type: "TUU" })])).toBe("no-key")
expect(tuuSetupState([p({ provider_type: "TUU", has_api_key: true })])).toBe("ready")
const all = [p({ id: 1 }), p({ id: 2, provider_type: "TUU" }), p({ id: 3, provider_type: "TUU", has_api_key: true }),
  p({ id: 4, provider_type: "TRANSBANK" }), p({ id: 5, is_active: false })]
expect(tuuListedProviders(all).map((x) => x.id)).toEqual([2, 3])
expect(tuuAssignableProviders(all).map((x) => x.id)).toEqual([1, 2])
```

- [ ] **Step 2:** `npm run test -- features/settings/components/tuuProviders` → FAIL (módulo inexistente).
- [ ] **Step 3:** Implementar lo declarado en Interfaces.
- [ ] **Step 4:** Mismo comando → PASS; `npm run type-check` limpio.
- [ ] **Step 5: Commit** `feat(settings): datos para administrar API keys de TUU`

### Task 3: Pantalla TUU

**Files:**
- Rename: `features/settings/components/TreasurySettingsView.tsx` → `TuuSettingsView.tsx` (y su test); el `.schema.ts` conserva nombre
- Create: `features/settings/components/TuuApiKeysSection.tsx`, `TuuApiKeyModal.tsx`, `tuuApiKeyModal.schema.ts`
- Modify: `features/settings/components/index.ts`, `features/settings/index.ts`, `features/treasury/components/TreasurySettingsModal.tsx` (import renombrado), `lib/__tests__/modal-policy.ratchet.test.ts` (`TuuApiKeyModal`: igual que `RcvApiKeyModal`)
- Test: `features/settings/components/__tests__/TuuSettingsView.test.tsx`

**Interfaces:**
- Consumes: Task 2.
- Produces: `TuuSettingsView({ onNavigate }: { onNavigate?: () => void })`, exportada por el barrel. Todo enlace interno llama `onNavigate` al hacer clic.

**Comportamiento:**
- Orden: aviso, «API keys», «Sincronización automática». Las keys y el aviso se muestran aunque falle la carga de la sincronización.
- Avisos (`Banner tone="warning"`): `no-providers` → «No hay proveedores de terminal de cobro.» con enlace «Ir a Proveedores» a `/treasury/terminal-cobro/providers`; `no-key` → «Ningún proveedor tiene API key de TUU.» Reemplazan al aviso actual.
- Sección «API keys»: descripción con el texto del modelo TUU; `Collection` sobre `tuuListedProviders`; botón «Asociar API key» (`Can treasury.change_paymentterminalprovider`, deshabilitado sin asignables).
- Como en SimpleAPI, el clic en la fila abre `TuuApiKeyModal` para ese proveedor: asociar si no tiene key; reemplazar si la tiene, con botón «Quitar» y `ActionConfirmModal`. Sin permiso, la fila no abre nada.
- `TuuApiKeyModal({ provider: PaymentTerminalProvider | null, assignable: PaymentTerminalProvider[], open, onOpenChange })`; con `provider === null` pide elegir proveedor.
- Schema: `{ provider_id: z.string().min(1, "Seleccione un proveedor"), api_key: z.string().trim().min(1, "Ingrese la API key") }`.
- Guardar: `updateProvider({ id, data })` con `{ api_key }`, más `provider_type: "TUU"` solo si no tenía key. El error de campo se lee con `getFieldErrorMessage(error, "api_key")`.

- [ ] **Step 1: Tests que fallan** (conservar los tres existentes, adaptando el mock). Casos nuevos:
  - `providers: []` → texto «No hay proveedores de terminal de cobro.»; enlace con `href="/treasury/terminal-cobro/providers"`; botón «Asociar API key» deshabilitado.
  - proveedores sin key → «Ningún proveedor tiene API key de TUU.»
  - TUU con key → ningún aviso; fila con «Configurada».
  - `isLoading: true` y `error` con `providers: []` → ningún aviso; con error hay botón «Reintentar».
  - asociar → `updateProvider` llamado con `{ id: 1, data: { provider_type: "TUU", api_key: "abc" } }`.
  - reemplazar → `data` es `{ api_key: "abc" }`.
  - rechazo por key repetida → el mensaje aparece en el modal y este sigue abierto.
  - quitar y confirmar → `removeProviderApiKey(1)`.
  - `can: () => false` → sin botón «Asociar API key» y el clic en la fila no abre modal.
  - clic en «Ir a Proveedores» llama `onNavigate`.
- [ ] **Step 2:** `npm run test -- TuuSettingsView` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm run test -- TuuSettingsView modal-policy` y `npm run type-check` → PASS.
- [ ] **Step 5: Commit** `feat(settings): administrar las API keys de TUU en su pantalla`

### Task 4: Separar Cuadre de SimpleAPI

**Files:**
- Create: `features/settings/components/FiscalMatchSettingsView.tsx` y `.schema.ts`
- Modify: `RcvSettingsView.tsx`, `RcvSettingsView.schema.ts` y sus tests
- Modify: `features/accounting/components/AccountingSettingsModal.tsx`, `app/(dashboard)/accounting/AccountingHeader.tsx`, `features/tax/components/FiscalMatchClientView.tsx` (+ tests)
- Create: `app/(dashboard)/accounting/settings/cuadre/page.tsx`

**Interfaces:**
- Produces: `FiscalMatchSettingsView()` en el barrel; `fiscalMatchSettingsSchema` con los dos campos y sus reglas actuales, `validateFiscalMatchSettings`; `rcvSettingsSchema` sin ellos.
- `RcvSettingsView` no tiene enlaces internos: su firma no cambia.

**Comportamiento:**
- Ambas vistas usan `useRcvSettings` / `useUpdateRcvSettings`; cada autoguardado envía solo sus campos. Cuadre exige `accounting.change_rcvsettings` como hoy.
- Textos de error y carga de `RcvSettingsView`: «configuración de SimpleAPI».
- Modal de Contabilidad: «Tasas IVA» y «Cuadre»; un `initialSection` desconocido cae en `vat-rates`.
- Enlace del aviso del Cuadre: `/accounting/rcv/cuadre?modal=settings&tab=cuadre`. La página `settings/cuadre` redirige a `/accounting/ledger?modal=settings&tab=cuadre`.
- `AccountingHeader` abre el modal cuando `modal=settings` aparece en una navegación (no solo al montar; ajustar el estado durante el render, sin efecto) y al cerrar quita `modal` y `tab` con `router.replace`.

- [ ] **Step 1: Tests que fallan:**
  - schema RCV: ya no valida los dos campos; los casos de rango y fecha se mueven al test del schema nuevo (0 y 241 fallan; 1 y 240 pasan).
  - `FiscalMatchSettingsView`: el `onSave` pasado a `useAutoSaveForm` llama `updateSettings` con exactamente `{ fiscal_match_start_date, terminal_match_window_minutes }`.
  - `RcvSettingsView`: no muestra el encabezado «Cuadre».
  - `AccountingHeader`: montado sin parámetros y re-renderizado con `modal=settings&tab=cuadre` → modal abierto; al cerrar, `router.replace` sin los parámetros; repetir lo vuelve a abrir.
  - `FiscalMatchClientView`: el enlace tiene el `href` nuevo.
- [ ] **Step 2:** `npm run test -- features/settings AccountingHeader FiscalMatchClientView` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Mismo comando y `npm run type-check` → PASS.
- [ ] **Step 5: Commit** `refactor(accounting): el Cuadre tiene su propia sección de ajustes`

### Task 5: Sección Integraciones y retiro de los lugares antiguos

**Files:**
- Modify: `features/settings/components/GlobalSettingsSidebar.tsx`, `GlobalSettingsModal.tsx`
- Create: `app/(dashboard)/settings/integrations/{page,layout,loading}.tsx`, `simpleapi/page.tsx`, `tuu/page.tsx`
- Modify: `app/(dashboard)/settings/SettingsHeader.tsx`, `SettingsPageClient.tsx`
- Delete: `features/treasury/components/TreasurySettingsModal.tsx`
- Modify: `features/treasury/index.ts`, `app/(dashboard)/treasury/TreasuryHeader.tsx`, `lib/__tests__/modal-policy.ratchet.test.ts`
- Modify (redirects): `app/(dashboard)/treasury/settings/page.tsx`, `treasury/settings/terminal-cobro/page.tsx`, `accounting/settings/rcv/page.tsx`
- Modify (textos): `RcvDocumentsClientView.tsx`, `RcvImportsClientView.tsx` y su test
- Test: `features/settings/components/__tests__/GlobalSettingsModal.test.tsx` (nuevo)

**Interfaces:**
- Consumes: `TuuSettingsView({ onNavigate })`, `RcvSettingsView`.
- Produces: secciones `integrations_simpleapi` e `integrations_tuu`; rutas `/settings/integrations/simpleapi` y `/settings/integrations/tuu`.

**Comportamiento:**
- Grupo «Integraciones» después de «Workflow». El modal pasa `onNavigate={() => onOpenChange(false)}` a `TuuSettingsView`.
- `integrations/page.tsx` redirige a `simpleapi`. El `layout.tsx` envuelve en `SettingsSaveStatusProvider` + `SettingsSaveBody` para que el estado de guardado se vea en las rutas.
- Pestaña «Integraciones» (icono `plug`, subpestañas SimpleAPI y TUU) en `SETTINGS_TABS`, título en el encabezado y tarjeta en la grilla («Integraciones» · «API keys y servicios externos»).
- Redirecciones: `/treasury/settings*` → `/settings/integrations/tuu`; `/accounting/settings/rcv` → `/settings/integrations/simpleapi`.
- Texto: «Configura el RCV en Configuración Global → Integraciones → SimpleAPI o usa «Sincronizar ahora».» (en Importaciones: «Activa la importación automática en Configuración Global → Integraciones → SimpleAPI o usa «Sincronizar ahora».»).
- `TreasuryHeader` queda sin botón ni estado de configuración.

- [ ] **Step 1: Tests que fallan:** con `initialSection="integrations_tuu"` se renderiza la vista TUU (mockeada) y su `onNavigate` llama `onOpenChange(false)`; con `integrations_simpleapi`, la de SimpleAPI; el riel contiene «Integraciones», «SimpleAPI», «TUU». Actualizar el texto esperado en `RcvDocumentsClientView.test.tsx`.
- [ ] **Step 2:** `npm run test -- GlobalSettingsModal RcvDocumentsClientView` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `rg -n "TreasurySettingsModal|RCV / SII|Configuración de Tesorería" app features lib` → solo comentarios o nada. `npm run test -- features app lib`, `npm run type-check`, `npm run lint`, `npm run build` → PASS (el build detecta fallos de `"use client"` en las páginas nuevas).
- [ ] **Step 5: Commit** `feat(settings): sección Integraciones en Configuración Global`

### Task 6: Drawer del proveedor sin API key

**Files:**
- Modify: `features/treasury/components/ProviderDrawer.tsx`, `providerDrawerSchema.ts`
- Test: `features/treasury/components/__tests__/TerminalDrawers.test.tsx`; borrar `providerDrawerSchema.test.ts` (solo prueba `api_key`)

**Comportamiento:**
- Sin campo ni valor `api_key`; `provider_type` sale del formulario y del schema.
- Crear envía `provider_type: "MANUAL"`; editar **no envía** `provider_type` ni `api_key`.
- Si `provider.provider_type === "TUU"`: línea «La API key se administra en Configuración Global → Integraciones → TUU.», con enlace a `/settings/integrations/tuu`.
- Los tipos de payload conservan `api_key` (lo usa Task 3).

- [ ] **Step 1: Tests que fallan:** proveedor TUU → no hay campo «API key» y el enlace tiene ese `href`; guardar una edición → `data` sin `provider_type` ni `api_key`; crear → `provider_type: "MANUAL"`.
- [ ] **Step 2:** `npm run test -- TerminalDrawers` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm run test -- features/treasury`, `npm run type-check`, `npm run lint` → PASS.
- [ ] **Step 5: Commit** `refactor(treasury): la API key deja el drawer del proveedor`

---

## Cierre

- `$PYTEST treasury core/tests` y `npm run test` completos; informar cualquier fallo previo a la rama.
- Revisión en navegador del modal y de las rutas: requiere el dev server o stack local; si no se hace, decirlo.
- No hacer push ni abrir PR sin que el usuario lo pida.

# Modal de NC/ND y filtro de documentos del SII — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Los asistentes de OC y NC/ND son el mismo tipo de modal, y al registrar una nota solo se ofrecen (y quedan vinculados) documentos del SII de su tipo y sentido.

**Architecture:** El sentido (venta/compra) sale del documento de origen, no de quien abre el asistente. El selector busca por contexto (`direction` + `sii_code`) en vez de por factura original. La nota deja de ser pestaña: `GlobalModalProvider` la monta como modal. El backend vincula el grupo elegido con un helper común a venta, compra y notas.

**Tech Stack:** Next.js 16, TypeScript, Zod, Vitest · Django 5, pytest.

**Spec:** `docs/superpowers/specs/2026-12-27-notas-modal-filtro-sii-design.md`

## Global Constraints

- Worktree `/home/pato/ERPGrafico-wt-notas-modal`, rama `feat/notas-modal-filtro-sii`. No tocar el checkout principal.
- NC = 61, ND = 56; `direction` = `sale` | `purchase`. RUT y monto solo ordenan.
- Modal: `BaseModal` con `size="full"`, `variant="wizard"`, `asDialog`; un clic fuera no cierra.
- Bordes: `headerClassName="border-b border-border"`, `footerClassName="border-t border-border"`, solo en OC y NC/ND.
- Venta dice «Emitir»; compra dice «Registrar».
- Invariantes de `AGENTS.md` (cero `any`, barrels, tokens). No correr tsc, eslint y vitest a la vez (memoria).

## Review Focus

- Nota de compra con línea exenta: el total mostrado debe ser el enviado (IVA por línea) → Task 1.
- Origen aún cargando: el título no debe decir «Emitir» en una compra → Task 2.
- Falla el vínculo con el SII (tipo incompatible, grupo ya tomado): la nota se crea igual y la transacción sigue sana → Task 4.
- Nota abierta desde el POS: el documento de abajo sigue visible y conserva su estado → Task 3.
- Cambio de ruta con el modal abierto: el modal se cierra → Task 3.

---

### Task 1: El sentido y los datos fiscales salen del documento de origen

**Files:**
- Modify: `frontend/features/billing/utils/salesNoteAdapter.ts`, `frontend/features/notes/types/index.ts`, `frontend/features/notes/hooks/useNoteWizardState.ts`, `frontend/features/notes/components/steps/NoteStep_Registration.tsx`, `frontend/features/notes/components/UnifiedNoteWizard.tsx`, `frontend/features/orders/components/OrderNoteWizard.tsx`
- Test: `salesNoteAdapter.test.ts`, `useNoteWizardState.test.ts` (existentes); crear `frontend/features/notes/components/__tests__/NoteRegistrationStep.test.tsx`

**Interfaces:**
- Produces: `NoteWizardSourceDocument.mode: NoteWizardMode` (`'sales' | 'purchase'`), obligatorio. `UnifiedNoteWizardProps` y `UseNoteWizardStateOptions` pierden `mode`; `NoteWizardState` gana `mode: NoteWizardMode` (`'sales'` hasta cargar). `NoteRegistrationStep` pierde `invoiceId`.

- [ ] **Step 1: Tests que fallan**

```ts
// salesNoteAdapter.test.ts (rawInvoice pasa a usar partner_tax_id y partner_name reales de la API)
expect(parseSalesNoteSource({ ...rawInvoice, is_sale_document: false }).mode).toBe('purchase')
expect(parseSalesNoteSource({ ...rawInvoice, is_sale_document: true }).mode).toBe('sales')
expect(parseSalesNoteSource({ ...rawInvoice, partner_tax_id: '76.123.456-7', partner_name: 'Papelera' }))
    .toMatchObject({ counterpartyRut: '76.123.456-7', counterpartyName: 'Papelera' })
// useNoteWizardState.test.ts: origen purchase, una línea afecta (1000 + 190) y una exenta (500 + 0), cantidad 1
expect(result.current).toMatchObject({ mode: 'purchase', totalNet: 1500, totalTax: 190, total: 1690 })
// NoteRegistrationStep.test.tsx: con DteRegistrationPanel simulado que guarda sus props; it.each de 4 casos
// [NOTA_CREDITO, sale, 61] [NOTA_DEBITO, sale, 56] [NOTA_CREDITO, purchase, 61] [NOTA_DEBITO, purchase, 56]
expect(props.direction).toBe(direction)
expect(props.fiscalMatchContext).toEqual({ sii_code: code, counterparty_rut: '76.123.456-7', amount: 1190 })
expect(props.invoiceId).toBeUndefined()
```

- [ ] **Step 2:** `npm run test -- features/notes features/billing/utils` → fallan los nuevos.
- [ ] **Step 3: Implementar.** Adaptador: esquema con `is_sale_document: z.boolean().nullish()`, `partner_tax_id`, `partner_name`; se retiran `customer_tax_id`/`tax_id`; solo `false` es compra. Hook: `totalTax` siempre suma `noteQuantity * taxAmountPerUnit` (lo mismo que se envía); se retiran `PricingUtils` y `useVatRate`. Asistente: los pasos usan `state.mode`; `items` usa siempre `selectionMode="select"`, como hoy en ambos flujos; el paso de fabricación solo entra en ventas.
- [ ] **Step 4:** mismo comando → pasa; `npm run type-check` limpio.
- [ ] **Step 5:** Commit `fix(notas): buscar en el SII por tipo y sentido de la nota`.

### Task 2: NC/ND y OC con el mismo modal

**Files:**
- Modify: `UnifiedNoteWizard.tsx`, `frontend/features/purchasing/components/PurchaseCheckoutWizard.tsx`, `frontend/lib/__tests__/drawer-frame.ratchet.test.ts` (quitar la entrada), `frontend/lib/__tests__/modal-policy.ratchet.test.ts` (agregar `{ kind: "wizard" }`)
- Test: `UnifiedNoteWizard.test.tsx`, `PurchaseCheckoutWizard.test.tsx`

**Interfaces:**
- Consumes: `state.mode` de Task 1. Produces: `UnifiedNoteWizard` como modal, mismas props sin `mode`.

- [ ] **Step 1: Tests que fallan**

```ts
const dialog = await screen.findByRole('dialog')
expect(dialog.querySelector('[data-slot="dialog-header"]')).toHaveClass('border-b')
expect(dialog.querySelector('[data-slot="dialog-footer"]')).toHaveClass('border-t')   // ambos asistentes
// Notas: venta → «Emitir Nota de Crédito»; compra → «Registrar Nota de Crédito» y sin «Emitir»
// Notas, con fetchSource pendiente: título «Nota de Crédito»
// Notas: con envoltorio PersistentPanelContext en true sigue siendo role="dialog"
```

- [ ] **Step 2:** `npm run test -- features/notes features/purchasing/components lib/__tests__` → fallan.
- [ ] **Step 3: Implementar.** Cambiar `Drawer` por `BaseModal` con las constantes globales, `hideScrollArea`, `onInteractOutside` con `preventDefault` y `subtitle` → `description`. Mientras `submitting`, no se cierra; mientras carga, sí. Éxito: «Nota emitida.» / «Nota registrada.».
- [ ] **Step 4:** mismo comando → pasa.
- [ ] **Step 5:** Commit `feat(notas): el asistente de NC/ND es un modal como el de compra`.

### Task 3: La nota deja de ocupar pestaña

**Files:**
- Modify: `frontend/components/providers/GlobalModalProvider.tsx`, `OrderNoteWizard.tsx`, `frontend/features/orders/index.ts`, `useOrderActionEngine.tsx` (nombre y comentario), `frontend/features/pos/hooks/usePosDocumentStack.ts`, `frontend/features/pos/components/SalesOrdersModal.tsx` y sus dos tests con mock
- Delete: `frontend/features/orders/components/NoteWizardTab.tsx`
- Docs: crear `docs/10-architecture/adr/0255-notas-en-modal.md` (Proposed; reemplaza la superficie y la pestaña de ADR-0143) y su fila en el índice; actualizar `component-drawer.md` §excepción de `defaultSize="100%"`, `component-modal.md` (bordes) y `module-layout-navigation.md` §2.1.1
- Test: `frontend/components/providers/__tests__/GlobalModalProvider.test.tsx`

**Interfaces:**
- Consumes: `OrderNoteWizard`, que ahora invalida documentos al terminar (`useInvalidateDocuments`).
- Produces: `openNoteWizard(note: NoteWizardTarget)`; `NoteTabState` se renombra `NoteWizardTarget`. Desaparecen el tipo de pestaña `note`, `openNote` y `POS_NOTE_WIZARD_LABEL`: el POS usa el modal global.

- [ ] **Step 1: Tests que fallan** (con `OrderNoteWizard` simulado)

```ts
// openNoteWizard({ invoiceId: 7, noteType: 'NOTA_CREDITO' }) con una ficha abierta en pestaña
expect(screen.getByTestId('note-wizard')).toHaveTextContent('7:NOTA_CREDITO')
expect(tabs).toHaveLength(1)                       // sigue solo la ficha, activa
// onOpenChange(false) → el asistente se desmonta y la ficha sigue activa
// cambio de pathname → el asistente se desmonta
// dentro de EntityNavigationScope, openNoteWizard abre el mismo modal y no llama a `open`
```

- [ ] **Step 2:** `npm run test -- components/providers features/pos` → fallan.
- [ ] **Step 3: Implementar.** Estado `note: NoteWizardTarget | null`, junto al de `openWorkbench`; se monta fuera de `PersistentPanelContext`, con `key` = `${noteType}:${invoiceId}`; se limpia al cambiar de ruta y en `closeEntity`. Escribir ADR y contratos.
- [ ] **Step 4:** mismo comando → pasa; `npm run type-check`; `grep -rn "NoteWizardTab\|openNote\b\|POS_NOTE_WIZARD_LABEL" frontend/{features,components}` sin resultados.
- [ ] **Step 5:** Commit `feat(notas): la nota se abre como modal, sin pestaña`.

### Task 4: La nota queda vinculada al documento del SII elegido

**Files:**
- Modify: `backend/tax/fiscal_match/services.py`, `backend/billing/note_checkout_service.py`, `backend/billing/services.py` (~1601), `backend/purchasing/services.py` (~1486), `frontend/features/billing/utils/salesNoteAdapter.ts`
- Test: crear `backend/billing/tests/test_note_fiscal_match.py`

**Interfaces:**
- Produces: `link_picked_group(fiscal_match_id: int | None, invoice: Invoice) -> bool`. Si el grupo no existe o ya tiene documento, devuelve `False`; aplica `link`/`erp` dentro de un `transaction.atomic()` propio; ante una excepción registra un `warning` y devuelve `False`.
- El id viaja en `registration_data["fiscal_match_id"]`; se retira el campo suelto `fiscal_match_id` del `FormData`.

- [ ] **Step 1: Tests que fallan** (fixture `env` como en `test_note_invoice_lines.py`; RCV y grupo como `rcv()` de `test_feeding.py`, sentido SALES)

```python
def test_note_takes_the_picked_sii_document(env):            # RCV 61, mismo RUT, folio y total
    assert RCVDocument.objects.get(pk=doc.pk).fiscal_match.invoice_id == note.id
def test_debit_note_takes_a_56(env): ...                     # misma aserción con ND/56
def test_incompatible_document_does_not_block_the_note(env): # RCV 33
    assert Invoice.objects.filter(pk=note.pk).exists()
    assert FiscalMatch.objects.get(pk=group.pk).invoice_id is None
def test_original_invoice_is_never_linked(env):
    assert not RCVDocument.objects.filter(fiscal_match__invoice=env["invoice"]).exists()
```

- [ ] **Step 2:** `DEBUG=1 CACHE_BACKEND=locmem CHANNEL_BACKEND=locmem venv/bin/python -m pytest billing/tests/test_note_fiscal_match.py` (con el venv del checkout principal) → falla.
- [ ] **Step 3: Implementar** el helper; llamarlo en las notas tras el asiento y antes del pago, y sustituir con él los dos bloques duplicados de venta y compra.
- [ ] **Step 4:** el test nuevo más `billing/tests purchasing/tests tax/tests/fiscal_match` → pasa; `ruff check` y `ruff format --check` en lo tocado.
- [ ] **Step 5:** Commit `fix(notas): vincular la nota al documento del SII elegido`.

### Task 5: Verificación final

- [ ] `npm run type-check`, `npm run lint` y `npm run test`, uno después de otro → limpios.
- [ ] Revisión de la rama completa por un revisor en Sonnet y corrección de lo importante.
- [ ] Informar qué falta ver en navegador: NC y ND de venta, de compra y desde el POS, en claro y oscuro (el servidor de desarrollo solo refleja el checkout principal).

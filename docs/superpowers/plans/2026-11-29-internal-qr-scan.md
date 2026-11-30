# QR internos con lector USB — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un escaneo USB de un QR `ERP<CÓDIGO><id>` abre la OT/OV: pestaña en el dashboard, OV en el POS; y el QR sale impreso en la hoja de OT, el ticket del POS y la impresión de la OV.

**Architecture:** Un parser puro (`lib/document-scan.ts`) es la única fuente del formato y del mapa código→label. Un listener global montado en `DashboardShell` detecta ráfagas de teclado y llama `openEntity`. El POS (ruta `app/pos`, layout propio sin `DashboardShell`) resuelve el escaneo en su buscador existente. El QR se imprime con un componente compartido `DocumentQr` (frontend) y con `qrcode` en el PDF de OT (backend).

**Tech Stack:** Next.js 16 + TS, vitest + Testing Library, `qrcode.react` (nueva dependencia), Django + `qrcode[pil]` (ya instalado), pytest.

**Spec:** `docs/superpowers/specs/2026-11-29-internal-qr-scan-design.md`

## Global Constraints

- Formato del código: `ERP` + código de tipo + `id` (pk), sin separadores, solo `[A-Z0-9]`. Ej.: `ERPOV42`, `ERPOT1234`.
- Códigos de tipo: `OV` → `sales.saleorder`, `OT` → `production.workorder` (de `DOMAIN_CONCEPTS[...].code` / `EntityPrefix`).
- Patrón: `^ERP([A-Z]+?)(\d+)$`; los códigos registrados se comparan del más largo al más corto.
- Ráfaga: intervalo entre teclas < 35 ms, ≥ 6 caracteres, cerrada por Enter.
- Escanear solo abre; nunca ejecuta acciones.
- Invariantes del repo: zero `any`, sin colores Tailwind crudos, barrels, `@/lib/api` solo en `features/*/api|hooks`, sin `useQuery`/`useMutation` en componentes.
- DoD: `npm run type-check`, `npm run lint`, tests afectados (vitest con Node 24 vía nvm; pytest local `DEBUG=1 CACHE_BACKEND=locmem CHANNEL_BACKEND=locmem venv/bin/python -m pytest` desde `backend/`).

## Review Focus

1. Escaneo con el foco en un `input` del dashboard (p. ej. un formulario abierto) → no abre nada y no altera el comportamiento del input. Test en Task 2.
2. Código de barras de producto que empieza con letras (`ERPX123`, `ABC123`) en el POS → sigue siendo búsqueda de producto, no error de documento. Test en Task 1 (`parseDocumentScan` → `null`) y Task 4.
3. Lector que envía la ráfaga con keydown de modificadores (`Shift` antes de cada mayúscula) → no debe romper la ráfaga. Test en Task 2.
4. Escaneo de una OT sin OV en el POS → feedback de error, el carrito intacto. Test en Task 4.
5. Escribir rápido a mano `ERP...` + Enter fuera de un input → se trata como escaneo (aceptado; es inofensivo: solo abre). Sin test; mencionarlo en el PR.

---

### Task 1: Parser y códigos de escaneo (frontend)

**Files:**
- Create: `frontend/lib/document-scan.ts`
- Test: `frontend/lib/__tests__/document-scan.test.ts`

**Interfaces:**
- Produces:
  - `SCAN_PREFIX = 'ERP'`
  - `SCANNABLE_DOCUMENTS: Readonly<Record<string, string>>` — `{ OV: 'sales.saleorder', OT: 'production.workorder' }`, construido desde `DOMAIN_CONCEPTS.ov/ot` (`code` → `entityKey`).
  - `parseDocumentScan(text: string): { label: string; id: number } | null` — `trim()` + `toUpperCase()` antes de comparar.
  - `buildDocumentScanCode(label: string, id: number): string | null` — `null` si el label no es escaneable.

- [ ] **Step 1: Write the failing test** — casos:
  - `parseDocumentScan('ERPOV42')` → `{ label: 'sales.saleorder', id: 42 }`
  - `parseDocumentScan(' erpot1234 ')` → `{ label: 'production.workorder', id: 1234 }`
  - `parseDocumentScan('ERPXX9')`, `'ERPOV'`, `'ERPOV0'`, `'7801234567890'`, `'OV-42'`, `'ERPOV42X'` → `null` (id 0 no es válido)
  - `buildDocumentScanCode('sales.saleorder', 42)` → `'ERPOV42'`; `buildDocumentScanCode('billing.invoice', 1)` → `null`
  - Ida y vuelta: para cada entrada de `SCANNABLE_DOCUMENTS`, `parseDocumentScan(buildDocumentScanCode(label, 7)!)` devuelve `{ label, id: 7 }`.
- [ ] **Step 2:** `cd frontend && npm run test -- lib/__tests__/document-scan.test.ts` → FAIL (módulo no existe).
- [ ] **Step 3:** Implementar en `frontend/lib/document-scan.ts`.
- [ ] **Step 4:** Mismo comando → PASS.
- [ ] **Step 5:** Commit `feat(documents): formato de código de escaneo ERP<código><id>`.

### Task 2: Detector global de escaneo en el dashboard

**Files:**
- Create: `frontend/features/documents/utils/scanBuffer.ts`
- Create: `frontend/features/documents/hooks/useDocumentScanner.ts` (`"use client"`)
- Create: `frontend/features/documents/components/DocumentScannerListener.tsx` (renderiza `null`, llama el hook)
- Modify: `frontend/features/documents/components/index.ts`, `frontend/features/documents/index.ts` (exportar `DocumentScannerListener`)
- Modify: `frontend/components/layout/DashboardShell.tsx` (montar `<DocumentScannerListener />` una vez)
- Test: `frontend/features/documents/__tests__/scanBuffer.test.ts`, `frontend/features/documents/__tests__/useDocumentScanner.test.tsx`

**Interfaces:**
- Consumes: `parseDocumentScan` (Task 1); `useGlobalModals().openEntity(label, id)`; `hasEntityDrawer(label)` de `@/lib/entity-drawers`.
- Produces:
  - `createScanBuffer(opts?: { maxGapMs?: number; minLength?: number }): { push(key: string, timeStamp: number): string | null; reset(): void }` — defaults 35 / 6. `push` acumula teclas de un carácter; si el gap con la tecla anterior ≥ `maxGapMs` reinicia el buffer con la tecla actual; ignora teclas no imprimibles (`Shift`, `Control`, `Alt`, `Meta`, `CapsLock`) sin cortar la ráfaga; en `Enter` devuelve el buffer si su longitud ≥ `minLength` (y reinicia), si no `null`.
  - `useDocumentScanner(): void`
  - `DocumentScannerListener(): null`

- [ ] **Step 1: Failing tests de `scanBuffer`:**
  - 7 teclas `ERPOV42` a 10 ms + `Enter` → `'ERPOV42'`
  - mismas teclas a 120 ms → `Enter` devuelve `null`
  - `Shift` intercalado a 5 ms antes de cada letra → sigue devolviendo `'ERPOV42'`
  - ráfaga de 4 caracteres + Enter → `null`
  - tras un gap largo a mitad, solo cuenta la parte posterior.
- [ ] **Step 2: Failing tests del hook** (mock de `useGlobalModals` y `hasEntityDrawer`; disparar `keydown` en `window` con `timeStamp` controlado o `vi.useFakeTimers` + `performance.now` mockeado):
  - ráfaga `ERPOT15` + Enter con foco en `document.body` → `openEntity('production.workorder', 15)` una vez
  - misma ráfaga con foco en un `<input>` → `openEntity` no llamado
  - ráfaga `ERPXX1` + Enter → no abre; `toast.error` llamado con `'Código no reconocido'`
  - ráfaga válida cuyo label no tiene drawer (`hasEntityDrawer` → false) → no abre; `toast.error`
  - tecleo lento `ERPOV42` + Enter → nada.
- [ ] **Step 3:** `npm run test -- features/documents/__tests__/scanBuffer.test.ts features/documents/__tests__/useDocumentScanner.test.tsx` → FAIL.
- [ ] **Step 4:** Implementar. El hook usa `event.timeStamp`; cuando reconoce un escaneo hace `preventDefault()` del Enter. Foco editable = `input`, `textarea`, `select` o `isContentEditable` en `document.activeElement`. Toasts con `sonner` (`toast.error`).
- [ ] **Step 5:** Montar `<DocumentScannerListener />` en `DashboardShell` (importado desde `@/features/documents`).
- [ ] **Step 6:** Tests → PASS; `npm run type-check && npm run lint` → sin errores.
- [ ] **Step 7:** Commit `feat(documents): abrir OT/OV escaneando su QR desde cualquier pantalla`.

### Task 3: Componente `DocumentQr` + QR en la impresión de la OV desde su ficha

**Files:**
- Modify: `frontend/package.json` (`npm install qrcode.react`)
- Create: `frontend/components/shared/DocumentQr.tsx`
- Modify: `frontend/components/shared/index.ts` (exportar)
- Modify: `frontend/features/orders/components/sheet/OrderSheet.tsx:207-224` (dentro de `PrintableLayout`, solo si `isSale`)
- Test: `frontend/components/shared/__tests__/DocumentQr.test.tsx`

**Interfaces:**
- Consumes: `buildDocumentScanCode` (Task 1).
- Produces: `DocumentQr({ label, id, size = 96, caption }: { label: string; id: number | null | undefined; size?: number; caption?: string }): JSX.Element | null` — renderiza `QRCodeSVG` de `qrcode.react` con `value = buildDocumentScanCode(label, id)`, `level="M"`, `marginSize={2}` y debajo el `caption` (o el código) en `text-3xs`. Devuelve `null` si `id` es nulo o el label no es escaneable (estado "empty"). Colores: negro sobre blanco vía `fgColor`/`bgColor` del componente (es tinta de impresión, no un token de tema).

- [ ] **Step 1: Failing test:** con `label='sales.saleorder', id=42` renderiza un `svg` y el texto `ERPOV42`; con `id={null}` y con `label='billing.invoice'` no renderiza nada.
- [ ] **Step 2:** `npm run test -- components/shared/__tests__/DocumentQr.test.tsx` → FAIL.
- [ ] **Step 3:** Instalar `qrcode.react` e implementar `DocumentQr`.
- [ ] **Step 4:** En `OrderSheet`, agregar `<DocumentQr label="sales.saleorder" id={order.id} caption="Escanee para abrir esta orden" />` centrado al final del `PrintableLayout`, solo cuando `isSale`.
- [ ] **Step 5:** Test → PASS; type-check + lint.
- [ ] **Step 6:** Commit `feat(orders): QR de la OV en su impresión`.

### Task 4: POS — abrir la OV escaneada + QR en el Ticket de Venta

**Files:**
- Modify: `frontend/features/pos/api/posApi.ts` (agregar `getWorkOrderSaleOrderId`)
- Create: `frontend/features/pos/hooks/usePosDocumentScan.ts`
- Modify: `frontend/features/pos/hooks/index.ts`
- Modify: `frontend/features/pos/components/SalesOrdersModal.tsx` (prop `initialOrderId`)
- Modify: `frontend/features/pos/components/POSClientView.tsx` (`handleSearchEnter` ~l.301, estado del modal ~l.780, ticket ~l.823)
- Modify: `frontend/components/shared/PrintableReceipt.tsx` (prop opcional `scanOrderId?: number | null` → `<DocumentQr label="sales.saleorder" id={scanOrderId} />` al pie)
- Test: `frontend/features/pos/hooks/__tests__/usePosDocumentScan.test.ts`, `frontend/features/pos/components/__tests__/SalesOrdersModal.initialOrder.test.tsx`

**Interfaces:**
- Consumes: `parseDocumentScan` (Task 1), `DocumentQr` (Task 3).
- Produces:
  - `posApi.getWorkOrderSaleOrderId(id: number): Promise<number | null>` — `GET /production/orders/{id}/`; acepta `sale_order` como objeto `{id}` o número (mismo criterio que `WorkOrderWizard.tsx:668`).
  - `type PosScanResult = { kind: 'order'; id: number } | { kind: 'error'; message: string } | { kind: 'not-document' }`
  - `usePosDocumentScan(): { resolveScan(text: string): Promise<PosScanResult> }`
    - no parsea → `not-document`
    - `sales.saleorder` → `order`
    - `production.workorder` → OV de la OT; sin OV → `error` `'La OT no tiene una orden de venta asociada'`; fallo de red/404 → `error` `'No se encontró la OT'`
    - otro label → `error` `'Este documento no se abre en el POS'`
  - `SalesOrdersModalProps.initialOrderId?: number | null` — al abrirse con valor, hace `setRoot({ label: 'sales.saleorder', id })` una vez por apertura.

- [ ] **Step 1: Failing tests de `usePosDocumentScan`** (mock de `posApi`): los cinco casos de arriba, incluido `'7801234567890'` → `not-document`.
- [ ] **Step 2: Failing test de `SalesOrdersModal`:** con `open` e `initialOrderId={42}` se renderiza `OrderSheet` con `id=42` (mock de `OrderSheet`) en vez de la lista.
- [ ] **Step 3:** Ejecutar ambos → FAIL.
- [ ] **Step 4:** Implementar API, hook y prop.
- [ ] **Step 5:** `POSClientView`: `handleSearchEnter` pasa a `async`; primero `resolveScan(term)`:
  - `order` → `setScannedOrderId(id)`, `setOrdersModalOpen(true)`, `setSearchTerm('')`, `triggerSuccess()`
  - `error` → `toast.error(message)`, `setSearchTerm('')`, `triggerError()`
  - `not-document` → la lógica de productos actual sin cambios.
  Pasar `initialOrderId={scannedOrderId}` al `SalesOrdersModal` y limpiar `scannedOrderId` al cerrarlo. Usar el término original (sin `toLowerCase`) para el parser.
- [ ] **Step 6:** Ticket: conservar `order_id` del `CheckoutResponse` en `completedSaleData` (hoy se castea a `TransactionData`; agregar `order_id` al tipo del estado, `Pick<CheckoutResponse, 'documents' | 'order_id'>`) y pasar `scanOrderId={completedSaleData.order_id}` a `PrintableReceipt`.
- [ ] **Step 7:** Tests → PASS; type-check + lint; correr también `features/pos` completo (`npm run test -- features/pos`).
- [ ] **Step 8:** Commit `feat(pos): abrir la OV escaneando su QR y QR en el ticket`.

### Task 5: Backend — QR de la OT con el código corto

**Files:**
- Create: `backend/core/scan_codes.py`
- Modify: `backend/production/services.py:2645-2655` y `:2722-2730` (`generate_pdf`, `generate_bulk_pdf`)
- Modify: `backend/production/templates/production/work_order_pdf.html:402` (y el equivalente en `work_order_bulk_pdf.html` si tiene texto de ayuda)
- Test: `backend/core/tests/test_scan_codes.py`, `backend/production/tests/test_pdf.py`

**Interfaces:**
- Produces:
  - `SCAN_PREFIX = "ERP"`
  - `document_scan_code(entity_prefix: str, pk: int) -> str` — `f"{SCAN_PREFIX}{entity_prefix}{pk}"`; `ValueError` si `entity_prefix` no es `[A-Z]+` o `pk <= 0`.
  - `WorkOrderPdfService._qr_png_base64(work_order) -> str` — PNG base64 con `document_scan_code(EntityPrefix.WORK_ORDER, work_order.pk)`; reemplaza los dos bloques duplicados y deja de usar `request.build_absolute_uri`.

- [ ] **Step 1: Failing tests:**
  - `document_scan_code("OT", 1234) == "ERPOT1234"`; `"ot"` y `pk=0` → `ValueError`.
  - En `test_pdf.py`: con `qrcode.QRCode.add_data` parcheado (`mocker.patch` / `unittest.mock.patch`), `WorkOrderPdfService.generate_pdf(wo)` lo llama con `f"ERPOT{wo.pk}"`; igual para `generate_bulk_pdf([wo])`.
- [ ] **Step 2:** Desde `backend/`: `DEBUG=1 CACHE_BACKEND=locmem CHANNEL_BACKEND=locmem venv/bin/python -m pytest core/tests/test_scan_codes.py production/tests/test_pdf.py -v` → FAIL.
- [ ] **Step 3:** Implementar; texto de ayuda del PDF: `Escanee este código con el lector del sistema para abrir la orden de trabajo.`
- [ ] **Step 4:** Mismo comando → PASS; `ruff check backend/core/scan_codes.py backend/production/services.py`.
- [ ] **Step 5:** Commit `feat(production): QR de la OT con código de escaneo`.

### Task 6: Imprimir la OT desde su drawer

**Files:**
- Modify: `frontend/features/production/api/productionApi.ts` (`printWorkOrderPdf`)
- Create: `frontend/features/production/hooks/usePrintWorkOrder.ts`
- Modify: `frontend/features/production/hooks/index.ts`
- Modify: `frontend/features/production/components/WorkOrderWizard.tsx:666` (`DocumentActionsMenu` → `onPrint`)
- Test: `frontend/features/production/__tests__/usePrintWorkOrder.test.ts`

**Interfaces:**
- Consumes: endpoint existente `GET /api/production/orders/{id}/print_pdf/` (respuesta `application/pdf`, `inline`).
- Produces:
  - `productionApi.printWorkOrderPdf(id: number): Promise<Blob>` — `api.get(..., { responseType: 'blob' })`.
  - `usePrintWorkOrder(): { printWorkOrder(id: number): void; isPrinting: boolean }` — `useMutation`; en éxito abre `URL.createObjectURL(blob)` en una pestaña nueva (`window.open`) para imprimir desde el visor de PDF del navegador y revoca la URL tras 60 s; en error `showApiError(err, 'Error al generar PDF')`.

- [ ] **Step 1: Failing test:** con `productionApi.printWorkOrderPdf` mockeado devolviendo un `Blob`, `printWorkOrder(5)` llama la API con `5` y `window.open` con la URL del blob; con rechazo llama `showApiError`.
- [ ] **Step 2:** Ejecutar → FAIL.
- [ ] **Step 3:** Implementar API + hook; en `WorkOrderWizard` pasar `onPrint={() => printWorkOrder(order.id)}` al `DocumentActionsMenu` del header.
- [ ] **Step 4:** Test → PASS; type-check + lint; `npm run test -- features/production`.
- [ ] **Step 5:** Commit `feat(production): imprimir la OT desde su ficha`.

### Task 7: Documentación y verificación manual

**Files:**
- Modify: `docs/20-contracts/component-entity-drawers.md` (sección breve "Abrir por escaneo": formato, detector global, prioridad del POS, cómo registrar un tipo nuevo en `SCANNABLE_DOCUMENTS` + `EntityPrefix`)
- Modify: `docs/20-contracts/export-formats.md` (QR de OT con código de escaneo)

- [ ] **Step 1:** Escribir las secciones (sin ADR: no cambia un contrato existente, agrega uno; si el revisor lo considera cambio de contrato, abrir ADR corto).
- [ ] **Step 2:** Verificación manual en el dev server (Mutagen conectado) con un lector USB real en PC con teclado ES/LatAm:
  - imprimir OT desde su ficha → escanear en el dashboard → abre la pestaña de la OT
  - imprimir OV desde su ficha y ticket del POS → escanear en el POS → abre la OV en el modal de órdenes
  - escanear la OT en el POS → abre su OV
  - escanear un producto en el POS → se agrega al carrito como antes
  - escanear con el foco en un formulario del dashboard → no pasa nada
  - QR legible en papel térmico de 80 mm (ajustar `size` de `DocumentQr` si no).
- [ ] **Step 3:** Commit `docs: apertura de documentos por escaneo QR`.

---
id: 0166
title: Los documentos impresos llevan un QR interno `ERP<código><id>` que el lector USB abre desde el dashboard o el POS
status: Accepted
date: 2026-11-30
author: frontend-team
---

# 0166 — QR internos para abrir documentos por escaneo

**Enmendado por:** ADR-0167 (Code 128 por defecto; QR configurable). **Relacionado:** ADR-0152 (`openEntity` como única vía para abrir un registro), ADR-0080 (`/d/{label}/{id}`, que este ADR no modifica). Diseño: [2026-11-29-internal-qr-scan-design.md](../../superpowers/specs/2026-11-29-internal-qr-scan-design.md).

## Contexto

El cajero que recibe a un cliente que vuelve a retirar un producto fabricado, y el vendedor que consulta una OT con un operador, tienen el documento en papel y lo buscan a mano. La red es privada, por HTTP y sin cámara: se usan lectores USB 2D en modo teclado, que escriben como un teclado US; con distribución ES/LatAm los símbolos (`: / - .`) llegan cambiados, así que un QR con una URL no sirve.

## Decisión

1. **Formato:** `ERP` + código de tipo (`EntityPrefix` / `DOMAIN_CONCEPTS.code`) + pk, solo `[A-Z0-9]` (`ERPOV42`, `ERPOT1234`). Fuente única: `lib/document-scan.ts` (`SCANNABLE_DOCUMENTS`, `parseDocumentScan`, `buildDocumentScanCode`) y su espejo `core/scan_codes.py`.
2. **Dashboard:** `useDocumentScanner` (sobre `useKeyboardScan`, montado en `DashboardShell`, fase de captura: el Enter del escaneo no llega al elemento enfocado) reconoce una ráfaga (< 35 ms entre teclas, ≥ 6 caracteres, Enter) y llama `openEntity(label, id)`. Con el foco en un campo editable no actúa.
3. **POS:** el buscador de productos resuelve primero el escaneo (`usePosDocumentScan`): una OV abre el modal de órdenes en esa OV; una OT abre su OV; todo lo que no sea un código de documento registrado (incluido un código de producto con forma `ERP…`) sigue como búsqueda de producto. Con el foco fuera de un campo editable, `useKeyboardScan` (el mismo detector de ráfagas del dashboard) captura el escaneo en la ventana y lo resuelve igual, solo en la vista de productos y sin un modal abierto; un código de producto sin coincidencia en la lista cargada queda como búsqueda.
4. **Escanear solo abre:** nunca cobra, entrega ni transiciona.
5. **Impresos:** `DocumentQr` (componente compartido) en la impresión de la OV y en el Ticket de Venta del POS (solo si la OV queda con retiro pendiente: `delivery_status` distinto de `DELIVERED`); el PDF de la OT usa el mismo código.

## Consecuencias

- Agregar un tipo escaneable = una entrada en `SCANNABLE_DOCUMENTS` (y en `EntityPrefix` si falta) + su drawer en `ENTITY_DRAWERS`.
- Un teléfono que escanee el QR solo verá texto; abrir desde teléfono requeriría URL + HTTPS interno (fuera de alcance).
- Los QR impresos antes de este cambio (OT con URL) dejan de abrir nada; se reimprimen.

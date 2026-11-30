---
id: 0167
title: Los códigos de documentos se imprimen en Code 128 por defecto; el QR queda detrás de una configuración
status: Accepted
date: 2026-11-30
author: frontend-team
---

# 0167 — Code 128 por defecto para los códigos de documentos

**Enmienda:** ADR-0166 §5 (impresos con QR). **Relacionado:** ADR-0166 (formato `ERP<código><id>`, detector y POS: sin cambios).

## Contexto

Los lectores USB disponibles son **1D (láser)**: leen códigos de barras pero no QR. La migración a lectores 2D está prevista, sin fecha.

## Decisión

1. Los impresos dibujan el código `ERP<código><id>` en **Code 128** por defecto. El contenido escaneado no cambia, así que el detector del dashboard, el POS y `SCANNABLE_DOCUMENTS` quedan igual.
2. La simbología es configurable con `code128` (por defecto) o `qr`:
   - Frontend: `NEXT_PUBLIC_DOCUMENT_CODE_SYMBOLOGY` → `DOCUMENT_CODE_SYMBOLOGY` en `lib/document-scan.ts`, que usa `DocumentCode` de `@/components/shared`. Ese componente reemplaza a `DocumentQr`.
   - Backend: `settings.DOCUMENT_CODE_SYMBOLOGY` → `core.scan_codes.document_code_data_uri`, que genera un SVG con `reportlab` o un PNG con `qrcode`, para el PDF de la OT.
   - Un valor desconocido cae a `code128`. Las dos variables deben tener el mismo valor.
3. No se imprimen ambos formatos a la vez.
4. El código no se imprime en texto legible: lleva el pk (`ERPOV20` para OV-17) y se confundiría con el número del documento, que el impreso ya muestra.

## Consecuencias

- Pasar a lectores 2D es cambiar las dos variables y reiniciar; no requiere código.
- Code 128 tolera peor el daño que un QR: en hojas de taller se imprime con altura fija (64 px en el PDF) y márgenes blancos.
- No se agregan dependencias: `jsbarcode` y `reportlab` ya estaban.

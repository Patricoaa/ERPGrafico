# QR internos para abrir documentos con lector USB — diseño

Fecha: 2026-11-29 · Estado: borrador para aprobación

## Intención

Reducir clics y digitación al abrir un documento que el usuario tiene en papel.

- **POS:** el cliente vuelve días después a retirar un producto fabricado. El cajero escanea el QR de su comprobante y se abre la OV en el POS (con la sesión de caja), lista para cobrar el saldo y entregar.
- **Resto del sistema:** un operador tiene una duda sobre una OT; el vendedor escanea el QR de la hoja de OT desde su PC y se abre la pestaña de la OT, desde la que navega a la OV y a los demás documentos relacionados (pestaña de relaciones ya existente).

Prioridad: OT y OV. El mecanismo queda abierto a cualquier entidad con drawer en `ENTITY_DRAWERS`.

## Objetivos

1. Un escaneo con lector USB abre el documento sin más interacción, desde cualquier pantalla de la app.
2. En el POS, escanear una OV (o una OT) abre la OV en el flujo de POS existente.
3. La hoja de OT y el comprobante de la OV llevan el QR, y ambos se pueden imprimir desde el frontend.
4. Agregar una entidad nueva al esquema = registrar un código, sin tocar el detector.

## No objetivos

- Escaneo con cámara (teléfono, webcam) y HTTPS interno.
- Sistema de impresión unificado para todas las entidades (proyecto aparte, posterior).
- Modernizar el resolvedor `/d/{label}/{id}` (mejora aparte: sirve a enlaces internos, no al QR).
- Acciones automáticas al escanear (cobrar, entregar, avanzar etapa): escanear solo **abre**.

## Anti-objetivos (fallaría aunque "funcione")

- El escaneo escribe basura en un campo de formulario que el usuario estaba llenando.
- Un código de barras de producto se interpreta como documento, o al revés, en el POS.
- Un lector sin configuración especial no funciona.

## Restricciones

- Red privada, HTTP, sin cámara: solo lectores USB 2D en modo teclado.
- Los lectores emulan teclado US; con distribución ES/LatAm los símbolos (`: / - .`) llegan cambiados. **El contenido del QR solo usa letras mayúsculas y dígitos.**
- Invariantes del repo: zero `any`, hooks de feature, barrels, `openEntity` como única vía para abrir registros (ADR-0152).

## Enfoques considerados

| | Contenido del QR | Detección | Trade-off |
|---|---|---|---|
| **A (elegido)** | Código corto alfanumérico `ERP<CÓDIGO><id>` | Ráfaga de teclas + Enter, global | Funciona con cualquier lector sin configurar; un teléfono solo verá texto |
| B | URL completa | Lector programado (layout o tecla prefijo) | Compatible con teléfono; depende de configurar cada lector a mano |
| C | Cualquiera | Atajo/botón "Escanear" abre un cuadro de captura | Robusto pero agrega un paso, contra el objetivo del POS |

El usuario eligió A.

## Diseño

### 1. Formato del código

`ERP` + código de tipo + `id` (pk), sin separadores. Ejemplos: `ERPOV42`, `ERPOT1234`.

- El código de tipo es el `EntityPrefix` existente (`OV` → `sales.saleorder`, `OT` → `production.workorder`).
- Se usa el `id`, no el `number`: es siempre numérico y único; `number` puede llevar prefijo de año con guion.
- Patrón: `^ERP([A-Z]+?)(\d+)$`. Los códigos de tipo registrados se comparan del más largo al más corto para evitar ambigüedad.
- Registro de códigos escaneables: un mapa único `código → label` del lado frontend (junto a `ENTITY_REGISTRY`, que ya tiene `code: 'OV'` y `entityKey`) y su espejo en el backend para generar el QR. Fuente de verdad del backend: `EntityPrefix`. Agregar una entidad = una entrada en cada lado + que el label tenga drawer.

### 2. Detector global (frontend)

Hook montado una vez en el layout del dashboard (`useDocumentScanner`), en una feature nueva o en `features/documents`.

- Escucha `keydown` en `window`. Acumula caracteres cuando el intervalo entre teclas es < ~35 ms; un Enter que cierra una ráfaga de ≥ 6 caracteres que cumple el patrón = escaneo.
- **Si el foco está en un campo editable** (`input`, `textarea`, `contenteditable`), el detector global no actúa. Excepción explícita: campos marcados como "acepta escaneo" (el buscador del POS) lo resuelven ellos mismos (§3).
- Al reconocer un código: `openEntity(label, id)`. Si el label no tiene drawer o el código no está registrado → toast de error (no se abre nada).
- Si el documento no existe o no hay permiso, el drawer muestra su estado de error habitual (el backend ya responde 404/403).
- Feedback: reutilizar el patrón de `ScannerFeedback` del POS (éxito/error) o un toast breve.
- El parser (`parseDocumentScan(text): { label, id } | null`) es una función pura exportada, testeable aparte y usada por el detector y por el POS.

### 3. POS

- El buscador de productos ya recibe los escaneos (`handleSearchEnter` en `POSClientView.tsx`). Antes de buscar producto, pasa el texto por `parseDocumentScan`:
  - `OV` → abre la OV en el flujo de POS existente (`SalesOrdersModal` / `OrderSheet` con `posSessionId`), directo a esa OV.
  - `OT` → resuelve su `sale_order` y abre esa OV. Si la OT no tiene OV → error con feedback.
  - Otro tipo → error ("este documento no se abre en el POS").
  - No coincide con el patrón → búsqueda de producto como hoy (el prefijo `ERP` evita choques con códigos de barras).
- El carrito no se toca: la OV se abre encima, como hoy desde la lista de órdenes.
- La OV se abre en cualquier estado; `OrderSheet` ya muestra estado y acciones disponibles (pagada, anulada, etc.).
- Dentro del POS el detector global no debe abrir pestañas de dashboard: el POS se considera superficie propia (el detector global se desactiva en rutas del POS o el POS lo intercepta primero).

### 4. Impresión del QR

- **Hoja de OT (PDF backend):** `WorkOrderPdfService` ya genera un QR con una URL; cambia el contenido a `ERPOT<id>` (individual y masivo) y el texto de ayuda. Se agrega en el drawer de OT una acción **Imprimir** que usa el endpoint existente `print_pdf` (hoy sin uso en el frontend), mediante un hook de la feature `production`.
- **Comprobante de la OV — en ambos impresos** (decisión del usuario):
  - **Ticket de Venta del POS** (`POSClientView.tsx`, `useReactToPrint` tras la venta): QR `ERPOV<id>` de la OV creada en el checkout (el id viene en la respuesta del checkout / `completedSaleData`).
  - **Impresión de la OV desde su ficha** (`OrderSheet` → `PrintableLayout`, 80 mm): QR `ERPOV<id>`, para OV creadas fuera del POS.
  - Render en frontend con una librería de QR a SVG (p. ej. `qrcode.react`), en un componente pequeño reutilizable (`DocumentQr`) que recibe `label` + `id` y arma el código con el mismo registro del §1. Tamaño legible en papel térmico de 80 mm (verificar con el lector real).

### 5. Pruebas

- Unitarias: `parseDocumentScan` (códigos válidos, desconocidos, códigos de barras de producto, prefijos ambiguos).
- Hook detector: ráfaga rápida abre; tecleo humano no abre; foco en input no abre.
- POS: escaneo de OV abre la OV; OT con OV abre la OV; OT sin OV y código de producto siguen su camino.
- Backend: el PDF de OT contiene `ERPOT<id>` (test de servicio sobre el contenido del QR, no del PNG).
- Verificación manual con un lector real en distribución ES/LatAm.

## Decisiones tomadas por el agente (revisables)

- Prefijo `ERP` y `id` en vez de `number`.
- Umbral de ráfaga ~35 ms / ≥ 6 caracteres (ajustable tras probar con el lector real).
- Escanear en un campo editable fuera del POS no hace nada.
- OT escaneada en el POS → abre su OV.
- La OV se abre en cualquier estado.

## Pendiente para el implementador

- Ubicación exacta del hook y del registro de códigos dentro de la estructura FSD.
- Elección final de la librería de QR en frontend.
- Mecanismo concreto para que el POS tenga prioridad sobre el detector global.

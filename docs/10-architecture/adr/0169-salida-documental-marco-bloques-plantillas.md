---
id: 0169
title: Salida documental única — hoja Carta desde un marco común con bloques, cuatro plantillas completas, textos fijos por tipo y un solo endpoint de PDF; 80mm solo en el ticket del POS
status: Accepted
date: 2026-11-30
author: core-team
---

# 0169 — Salida documental: marco, bloques y plantillas

**Enmendado por:** [ADR-0258](0258-fichas-sin-vista-previa-del-pdf.md) (la ficha ya no ofrece «Vista previa»; §7).

**Reemplaza:** [export-formats.md](../../20-contracts/export-formats.md) §«Templating PDF (WeasyPrint)» y la fila «Documento singular» (`/{entity}/{id}/document/?format=pdf`). **Enmienda:** [component-document-sheet.md](../../20-contracts/component-document-sheet.md) §4 (acciones de la ficha: «Imprimir» pasa a Vista previa · Descargar PDF · Imprimir). **Relacionado:** ADR-0080 / ADR-0168 (labels y `DocumentTypeRegistry`), ADR-0083 (ficha documental), ADR-0091 (inmutabilidad económica), ADR-0116 (configuración solo de gestión), ADR-0118 (cero N+1), ADR-0166 / ADR-0167 (código de escaneo en impresos). Issue #394.

## Contexto

La auditoría del issue #394 (30-11-2026) encontró cuatro maneras de producir un documento impreso, sin nada en común entre ellas:

| Motor | Dónde | Documentos |
|---|---|---|
| WeasyPrint | `production/services.py` (`WorkOrderPdfService`), `treasury/pos_report_pdf.py`, `contacts/period_result_pdf.py` | OT individual y masiva, informe POS X/Z, resultado del período |
| ReportLab | `hr/payroll_pdf.py` | Liquidación de sueldo |
| react-to-print | `usePrintableDrawer` + `PrintableLayout` en 38 drawers; `POSClientView`, `POSReport`, `InventoryDocumentDrawer` | OV, OC, factura, guías, pagos, asientos, F29… y fichas de datos maestros |
| `window.print` | `BarcodeModal` | Etiquetas de código de barras |

Problemas concretos:

- **Formato equivocado.** `PrintableLayout` fija `@page { size: 80mm auto }`. La orden de compra que va al proveedor, la factura, el F29 y el libro mayor salen como ticket térmico, sin cabecera de empresa ni datos de la contraparte: solo descripción, cantidad y total.
- **Sin base común.** Las cuatro plantillas HTML repiten `@page`, tipografía y colores escritos a mano; ninguna usa `{% extends %}`. La OT individual (A4, Inter, paleta zinc) y la masiva (sin `@page`, Arial 10px) tienen diseños distintos. La liquidación usa Carta y las demás A4.
- **Identidad incompleta.** Solo 2 de los 5 generadores del backend leen `CompanySettings`. La OT imprime el texto fijo «ERPGrafico.» en lugar del logo. Las fuentes que piden las plantillas (`Inter`) no están instaladas en la imagen, así que WeasyPrint usa la del sistema.
- **Duplicados y contradicciones.** El informe POS existe dos veces (80mm en el navegador y A4 en el backend) con layouts distintos. ReportLab está explícitamente rechazado en `export-formats.md` y aun así lo usa la liquidación. `usePrintTransaction` está exportado y no tiene consumidores.
- **Entrega distinta en cada caso.** La OT abre el PDF en una pestaña, la liquidación, el informe POS y el resultado del período lo descargan con tres copias del patrón blob → `<a download>` (una dentro de `hrApi.ts`), y los drawers abren el diálogo del navegador. No hay vista previa. Hay cuatro rutas distintas (`print_pdf`, `download_pdf`, `pdf`, `result_pdf`) y ninguna sigue la convención de `export-formats.md`.
- **Impresión sin valor.** 18 drawers de datos maestros (usuario, grupo, UoM, bodega, terminal, producto, contacto…) imprimen su ficha en 80mm.

Lo que sí está bien y se conserva: el disparador ya es uno solo. «Imprimir» vive en `DocumentActionsMenu` (ADR-0083) o en la cabecera del drawer.

Los documentos de las fichas ya comparten una anatomía: `TransactionalDocument` (`core/models/abstracts.py`) aporta número, estado, neto, IVA, total y auditoría, y la ficha documental muestra título y subtítulo, Contexto (una fila de hasta 4 campos), tabla de líneas, caja de totales y notas. El impreso debe ser la versión en papel de esa misma anatomía.

Fuera de alcance: los DTE legales. El folio viene de TUU/RCV (ADR-0140), así que el ERP no genera un PDF tributario timbrado.

## Decisión

### 1. Dos formatos, una sola excepción

- **Hoja** para todo documento: tamaño **Carta por defecto**, con **A4** y **Oficio** como opciones de configuración.
- **Ticket de 80mm solo en el POS**: el ticket de venta (`PrintableReceipt`) y la versión de caja del informe X/Z. Siguen saliendo del navegador (react-to-print), porque van directo a la impresora térmica conectada al equipo. Toman logo y datos de empresa de la misma fuente que la cabecera del marco. Tienen un único diseño; las plantillas de hoja no se les aplican.
- Las etiquetas de código de barras (`BarcodeModal`) quedan fuera de este ADR.

### 2. Un marco común con bloques

Todo documento en hoja se renderiza con WeasyPrint desde **un marco** y un **catálogo cerrado de bloques**:

| Bloque | Contenido |
|---|---|
| **Cabecera** *(marco)* | Logo, razón social, RUT, giro, dirección; tipo de documento, número, fecha y estado; marca de agua BORRADOR / ANULADO cuando corresponde |
| Partes | Contraparte (cliente, proveedor, trabajador) y un segundo destino opcional |
| Contexto | Grilla de 3–4 campos clave (la misma fila Contexto de la ficha) |
| Indicadores | Hasta 4 cifras destacadas |
| Monto | Importe en grande y en palabras |
| Tabla | Columnas declaradas por el documento; secciones y subtotales opcionales |
| Totales | Neto · IVA · total, o haberes · descuentos · líquido |
| Notas | Notas propias del documento |
| Texto fijo | Texto configurado por tipo de documento (§5) |
| Firmas | Líneas de firma con su rol |
| **Pie** *(marco)* | Texto de pie de la empresa, código de escaneo (ADR-0166/0167, solo el símbolo, sin el texto debajo), «Pág. x de y», fecha y usuario que generó |

Un bloque propio solo se permite cuando ningún bloque del catálogo lo expresa. Hoy hay uno: **Especificaciones** de la OT, pares etiqueta–texto tomados de `stage_data`: descripción, tipo de impresión, el texto de cada fase activa (preimpresión, impresión, postimpresión), diseño y folio. La OT no guarda formato, papel o tintas en campos propios; van en el texto de cada fase.

Los documentos se agrupan en **cinco arquetipos**. Son combinaciones habituales de bloques, no clases ni plantillas aparte:

| Arquetipo | Documentos | Bloques |
|---|---|---|
| Comercial con líneas | OV, OC, factura / nota (copia interna), guía de despacho, recepción de compra, devoluciones de venta y compra, documento de inventario, movimiento de stock | Partes · Contexto · Tabla · Totales · Notas · Texto fijo · Firmas (guía y recepción) |
| Comprobante de monto | Pago / cobro, movimiento de tesorería, cheque, lote de terminal, movimiento con empleado, distribución de resultados | Partes · Monto · Contexto · Tabla (documentos imputados) · Firmas. La distribución lleva además el estado de resultados congelado del ejercicio (ver «Resultado del período») |
| Informe de período | Informe POS X/Z, resultado del período, libro mayor, extracto bancario, período contable, F29, asiento contable | Contexto · Indicadores · Tabla con secciones y subtotales · Firmas (informe POS) |
| Liquidación | Liquidación de sueldo | Partes · Indicadores · Tabla (haberes y descuentos) · Totales · Firmas |
| Operativo | Orden de trabajo, lista de materiales | Contexto · Especificaciones (OT) · Tabla (materiales y procesos) · Notas · Texto fijo (OT) |

La copia interna de una factura o nota lleva en el pie «Copia interna — no válida como documento tributario».

Ajustes de la fase 4:

- **Resultado del período** no es un documento aparte: el estado de resultados congelado del ejercicio (`FiscalYear.income_statement_snapshot`) va como tabla con secciones dentro del PDF de la distribución de resultados, que es donde se consulta. Sin copia congelada, la distribución se imprime sin esa tabla.
- **Diario bancario** se quita de la lista: la ficha «Caja/Banco» (`BankJournalDrawer`) es configuración, no un informe; pierde «Imprimir» como el resto de los datos maestros.
- **Libro mayor** depende del rango elegido en pantalla: el registro acepta `params` (querystring → argumentos de `build`, `PrintableParamsError` → 400) y el hook `useDocumentOutput` los envía. Imprime hasta 200 movimientos, el mismo tope del selector, y avisa si el período quedó truncado.
- **Informe POS**: X o Z según el estado de la sesión (abierta o cerrada); no hay parámetro `type`.
- El catálogo de valores suma `percent`; el bloque Indicadores admite hasta 4 cifras y el bloque Monto escribe el importe en palabras (`amount_in_words`).

Una OV en borrador se imprime como **Orden de venta**, con su estado en la cabecera. No existe un título «Cotización» ni una línea de validez.

### 3. Registro de documentos imprimibles

- Código nuevo en `backend/core/documents/output/`, junto al `DocumentTypeRegistry` existente:
  - `blocks.py`: dataclasses tipadas de cada bloque (`Parties`, `Context`, `Table`, `Totals`, …) y `PrintDocument` (cabecera + lista ordenada de bloques).
  - `registry.py`: `PrintableRegistry.register(label, build)`, donde `build(obj) -> PrintDocument`. Un label no registrado no es imprimible.
  - `renderer.py`: `PrintDocument` + `DocumentSettings` → HTML (`core/templates/documents/frame.html` + `blocks/*.html`) → PDF con WeasyPrint.
- Cada app declara sus documentos en `{app}/printables.py` (sales, purchasing, billing, inventory, treasury, accounting, tax, hr, production, contacts) y se registran en `ready()`.
- El builder **no ejecuta consultas por fila**: carga el documento con un selector que precarga lo que el PDF lee (ADR-0118). Un test por documento fija el número de consultas.
- El builder recibe datos de dominio y no formatea presentación: el renderer aplica moneda, fechas y cantidades con los mismos criterios que la UI.

### 4. Cuatro plantillas completas

La empresa elige **una plantilla entera**; no hay controles por elemento. La estructura (bloques y su orden) es idéntica en las cuatro. Cada plantilla es un archivo de estilos (`core/templates/documents/css/{id}.css`, incluido en línea sobre una base común `base.css`) sobre el mismo HTML.

| Plantilla | Letra | Cabecera | Tablas | Color |
|---|---|---|---|---|
| **Sobria** *(por defecto)* | Onest | Logo a la izquierda, número a la derecha | Encabezado subrayado, filete fino por fila | Solo negro |
| **Corporativa** | Archivo | Banda con el color de marca | Encabezado relleno, filas alternadas | Color de marca de la empresa |
| **Clásica** | Source Serif 4 | Membrete centrado, versalitas | Filetes arriba y abajo, doble filete en el total | Solo negro |
| **Técnica** | Onest + JetBrains Mono | Grilla con el número en recuadro | Grilla completa | Solo negro, contraste alto |

Las fuentes viajan con el código en `core/documents/output/fonts/` (Onest, Archivo, Source Serif 4 y JetBrains Mono; OFL, variables y recortadas a latín) y se declaran con `@font-face` local; la imagen de Docker no cambia. Ningún PDF depende de fuentes del sistema ni de la red.

### 5. Configuración

- **`CompanySettings.brand_color`** (nuevo, en Empresa → Identidad Visual): color hexadecimal opcional. Lo usa solo la plantilla Corporativa; si está vacío, usa un azul por defecto de la plantilla. Con un color claro (por ejemplo amarillo) el texto sobre el color pasa a tinta y los títulos sobre blanco usan una variante oscura, para que se lean. Reemplaza a `primary_color`/`secondary_color`, que el frontend aún enviaba aunque el modelo los había eliminado.
- **`DocumentSettings`** (nuevo singleton en `core`, entidad de configuración solo de gestión según ADR-0116), editable en **Configuración Global → Empresa → Documentos**:

  | Campo | Tipo |
  |---|---|
  | `template` | `sobria` · `corporativa` · `clasica` · `tecnica` (por defecto `sobria`) |
  | `paper_size` | `letter` · `a4` · `legal` (por defecto `letter`) |
  | `footer_text` | Texto libre del pie (por ejemplo, datos de transferencia) |
  | `sale_order_terms` | Texto fijo de la OV («Condiciones comerciales») |
  | `purchase_order_terms` | Texto fijo de la OC («Condiciones de compra») |
  | `work_order_terms` | Texto fijo de la OT («Instrucciones de planta») |

- La pantalla incluye una **vista previa**: `POST /api/core/document-settings/preview/` recibe los valores sin guardar (y el color de marca) y renderiza una OV ficticia; no toca documentos reales ni el endpoint de PDF. Exige el permiso de cambiar la configuración. La configuración se lee y guarda en `GET/PATCH /api/core/document-settings/current/`.

### 6. Textos fijos por tipo (OV, OC, OT)

- **Texto plano, sin variables.** Los datos que cambian por documento (plazo de pago, fecha de entrega, bodega, N° de OC) ya salen en Contexto. Variables dentro del texto los repetirían y exigirían un intérprete.
- **Máximo 600 caracteres** por texto, validado en el serializer, para que no empuje totales y firmas a una segunda hoja.
- **Se guarda una copia al confirmar OV y OC.** `SaleOrder.terms_snapshot` y `PurchaseOrder.terms_snapshot` guardan el texto vigente en la transición a confirmado (en el service, dentro de la misma transacción). El PDF de un documento confirmado imprime la copia; el de un borrador imprime el texto vigente. Es coherente con ADR-0091: lo acordado en un documento confirmado no cambia al editar la configuración.
- **La OT no guarda copia.** Es un documento interno y siempre imprime las instrucciones vigentes.
- **Notas de la OV.** `SaleOrder` ya tenía `notes` por `DocumentNotesMixin`, pero no se podía escribir: se agrega a `CreateSaleOrderSerializer` y al paso de entrega del checkout («Notas de la orden»). En la lectura de OV y OC, `notes` sigue siendo la lista de notas de crédito/débito; el PDF lee el campo del modelo directamente.
- La OC creada automáticamente para un servicio tercerizado de la OT también guarda la copia, porque nace confirmada.

### 7. Un endpoint y un hook

- **Backend:** `GET /api/core/documents/{label}/{id}/pdf/`, junto a las rutas `documents/{label}/{id}/` existentes. Exige `DocumentTypeRegistry.view_permission(label)` y que el label esté en `PrintableRegistry`. Responde `application/pdf` con `Content-Disposition: inline` (o `attachment` con `?download=1`). Síncrono: un documento singular cabe en el umbral sync de `export-formats.md`. La vista no supera 20 líneas (invariante 10).
- Se eliminan los endpoints `production/…/print_pdf`, `production/…/bulk_pdf`, `hr/payrolls/{id}/download_pdf`, `treasury/…/pdf` y `contacts/profit-distributions/{id}/result_pdf`.
- **Frontend:** `useDocumentOutput({ label, id })` en `features/documents/hooks/` con `preview()`, `download()` y `print()`, y `DocumentPreviewModal` (PDF en un iframe, con Descargar e Imprimir). Es el único lugar que pide el PDF y maneja el blob.
- `DocumentActionsMenu` recibe `output?: { onPreview, onDownload, onPrint }` (callbacks; `components/shared` no importa hooks de features) y muestra **Vista previa · Descargar PDF · Imprimir** en lugar de `onPrint`. La ficha conecta ahí las acciones de `useDocumentOutput` y monta `DocumentPreviewModal`. `onPrint` queda deprecado hasta que el último documento migre. El backend expone `Content-Disposition` en `CORS_EXPOSE_HEADERS` para que el frontend lea el nombre del archivo.

### 8. Retiros

- **Impresión masiva de OT**: endpoint, acción de lista en `useWorkOrderListActions` y `work_order_bulk_pdf.html`. No hay impresión masiva en esta etapa; el marco permite agregarla después sin rediseño.
- **Impresión de datos maestros**: se quita «Imprimir» de los 18 drawers (usuario, grupo, empleado, inasistencia, cuenta contable, N° de transacción, terminal POS, dispositivo, proveedor de terminales, medio de pago, cuenta de tesorería, categoría, UoM, categoría de UoM, producto, bodega, contacto, terminal de configuración). La **LdM** sí se imprime: se usa en planta.
- **Frontend**: `PrintableLayout`, `usePrintableDrawer`, `DrawerPrintButton`, `usePrintTransaction`, `usePrintWorkOrder`, `useDownloadPOSReportPDF`, `useDownloadPeriodResult`, `downloadPayrollPdf`, la prop `onPrint` de `DocumentActionsMenu` y `DocumentSheet`, y `printable`/`onPrint` de `useDrawerIdentity` y del registro de entidades. Las acciones de lista que descargan un PDF (informe POS) usan `useDocumentDownload()`; la descarga de liquidaciones del perfil usa el endpoint único.
- **Backend**: `hr/payroll_pdf.py`, `treasury/pos_report_pdf.py`, `contacts/period_result_pdf.py`, `WorkOrderPdfService` y sus plantillas. `reportlab` sigue en `requirements.txt` porque lo usa `core/scan_codes.py`.

## Consecuencias

**Positivas**

- Un cambio de presentación se hace en un solo lugar: marco, bloque o plantilla.
- Un documento imprimible nuevo es un builder de unas decenas de líneas en su `printables.py`, sin HTML ni CSS propios.
- Todos los documentos llevan la identidad de la empresa y tienen el mismo comportamiento: vista previa, descarga e impresión desde el mismo menú.
- Los documentos que salen de la empresa (OV, OC, guía, comprobantes, liquidación) pasan de ticket a hoja con partes, contexto y condiciones.
- Las condiciones de una OV u OC confirmada quedan fijas aunque cambie la configuración.
- Se elimina un motor (ReportLab para documentos), cuatro endpoints, cuatro plantillas sueltas, un informe duplicado y el código de impresión de 38 drawers.
- Sin infraestructura nueva: WeasyPrint y sus librerías ya están en la imagen.

**Negativas**

- Imprimir pasa a depender del backend: una OV ya no se imprime desde el navegador sin conexión al servidor. El POS no se ve afectado.
- WeasyPrint tarda más que el diálogo del navegador. Hay que medir el tiempo de los documentos más largos (libro mayor, informe POS) en el servidor de desarrollo, que tiene una CPU antigua, antes de cerrar la fase de informes.
- La flexibilidad está acotada a propósito: una empresa que quiera otra disposición de bloques no puede lograrla desde la configuración. Se acepta para mantener el alcance de una PYME.
- Migración amplia: unos 26 componentes de fichas, 10 `printables.py`, tres migraciones (`core`, `sales`, `purchasing`) y la reescritura de los tests de los PDF actuales.

## Alternativas consideradas

- **Editor por elemento** (color, fuente, márgenes, densidad por separado). Multiplica las combinaciones que hay que probar y permite resultados que se ven mal. Cuatro plantillas completas cubren los estilos que una PYME necesita.
- **Editor visual de plantillas** (arrastrar bloques, HTML editable). Desproporcionado para el tamaño del ERP y rompe la estructura común.
- **Imprimir desde el navegador con un layout A4 compartido.** Evita el backend, pero el resultado depende del navegador (márgenes, encabezados de impresión, saltos de página) y no deja un PDF para descargar o adjuntar.
- **Variables en los textos fijos** (`{plazo}`, `{entrega}`). Repiten lo que ya muestra Contexto y requieren validar e interpretar plantillas.
- **No guardar copia de los textos fijos.** Una OV reimpresa mostraría condiciones que no eran las acordadas.
- **OV en borrador como «Cotización» con validez.** Descartado por decisión de producto: el ERP no tiene cotización como entidad y la OV en borrador se imprime como tal.
- **Mantener ReportLab para la liquidación.** Contradice el contrato y deja un documento fuera de las plantillas.

## Plan de implementación

| Fase | Alcance | Días aprox. |
|---|---|---|
| 0 | Este ADR. Retiro de la impresión masiva de OT y de «Imprimir» en los 18 drawers de datos maestros. | 1–2 |
| 1 | `core/documents/output/` (bloques, registro, renderer), marco y plantilla Sobria, fuentes empaquetadas, `DocumentSettings` (plantilla, papel, pie) + migración, endpoint único, `useDocumentOutput`, `DocumentPreviewModal`, `DocumentActionsMenu.output`. Validación con la OV. | 4–5 |
| 2 | Plantillas Corporativa, Clásica y Técnica. `CompanySettings.brand_color` en Identidad Visual. Empresa → Documentos con vista previa. | 3–4 |
| 3 | Arquetipos comercial y operativo: OV, OC, factura / nota, guía, recepción, devoluciones, documentos de inventario, OT y LdM. Bloque Texto fijo, `SaleOrder.notes`, `terms_snapshot` en OV y OC. Retiro de `WorkOrderPdfService`. | 5–6 |
| 4 | Comprobantes, informes y liquidación. Retiro de `payroll_pdf.py`, `pos_report_pdf.py`, `period_result_pdf.py`, del A4 propio del informe POS y del código de impresión restante del frontend. | 4–5 |

Total estimado: 17–22 días.

## Referencias

- Issue #394. Explicación visual con las cuatro plantillas, los cinco arquetipos e inventario de documentos: compartida en el issue.
- Contratos a actualizar: [export-formats.md](../../20-contracts/export-formats.md) (templating PDF, documento singular, ReportLab), [component-document-sheet.md](../../20-contracts/component-document-sheet.md) §4 (acciones), [permission-config-entities.md](../../20-contracts/permission-config-entities.md) (`DocumentSettings`).
- Playbooks que aplican: [add-export-pdf-excel.md](../../30-playbooks/add-export-pdf-excel.md) (se reescribe para `printables.py`), [add-settings-panel.md](../../30-playbooks/add-settings-panel.md), [add-migration.md](../../30-playbooks/add-migration.md), [deprecate-feature.md](../../30-playbooks/deprecate-feature.md).

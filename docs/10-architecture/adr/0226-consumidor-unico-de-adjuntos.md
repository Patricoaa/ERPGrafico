---
id: 0226
title: Un solo consumidor de adjuntos con tres fuentes (archivo, Nextcloud, entidad del ERP)
status: Proposed
date: 2026-12-15
author: fullstack-team
---

# 0226 — Consumidor único de adjuntos

**Issue:** #768. **Relacionado:** #767 (integración con Nextcloud), ADR-0080 (`DocumentRef`), ADR-0168 (navegador de documentos), ADR-0198 (configuración de integraciones).

## Contexto

Adjuntar un archivo tiene hoy cuatro implementaciones de interfaz y ningún punto de entrada común en el servidor:

- `DocumentAttachmentDropzone` (un archivo; 7 consumidores), `DesignFilesField` (varios archivos, interno de manufactura), `<Input type="file">` sin envoltorio (`DocumentCompletionModal`, `TaskActionCard`) y un `<input hidden>` con clip (`CommentComposerForm`).
- `AttachmentList` está exportado por el barrel pero **no tiene ningún consumidor**. Cada superficie dibuja su propia lista: `PrepressStep` (filas `surface-item`), `DesignFilesField`, los enlaces de `TaskActionCard` y `CommentAttachmentsView` (lista compacta para el rail de 288 px de los comentarios, ADR-0111).
- Cada consumidor arma su `FormData` con nombres distintos (`document_attachment`, `file`…).
- `Attachment.objects.create` se llama desde unos ocho sitios (`production/services.py`, `workflow/services.py`, entre otros).
- `Attachment.file` es obligatorio: el modelo solo representa archivos subidos.

Se quiere sumar dos fuentes (#767): un explorador de Nextcloud y una referencia a una entidad del ERP. Sumarlas sobre el estado actual obligaría a repetir el trabajo en cada consumidor.

## Decisión

1. **Alcance.** El consumidor único cubre los adjuntos que se guardan asociados a una entidad:
   - **Tipo A, respaldo persistente de un documento** (`DteFolioFields`, `PaymentModal`, `MonthlyInvoiceModal`, `DocumentCompletionModal`, `F29CloseStep`): solo fuente «archivo».
   - **Tipo B, archivos de trabajo** (`PrepressStep`, evidencia de `WizardRightSidebar` y `TaskActionCard`, comentarios): las tres fuentes, según lo declare cada consumidor.
   - **Tipo C, entrada de datos que se lee y se descarta** (`StatementImportModal`, `DataManagement`, logo de la empresa, imagen de producto): **fuera de alcance**; siguen con su control propio.
2. **Componentes** (en `@/components/shared`, contrato en [component-attachment-field.md](../../20-contracts/component-attachment-field.md)):
   - `AttachmentField`: un botón «Adjuntar» con menú de fuentes más la zona de arrastrar y soltar. Cada consumidor declara `sources` y sus reglas (`accept`, `multiple`, tamaño, máximo de archivos).
   - `AttachmentList`: único renderizador, una fila por tipo de adjunto, con abrir y borrar. Tiene dos densidades (`grid` y `compact`; esta última reemplaza a `CommentAttachmentsView`).
   - El valor es una unión discriminada validada con Zod: `upload | nextcloud | entity`.
   - Una fuente no habilitada, o no configurada en el entorno, no aparece en el menú. Sin Nextcloud el botón se reduce a «archivo».
3. **Entidad del ERP = referencia viva.** Se guarda tipo (`label`) e id; no se copia el documento. Se resuelve con `DocumentRef` (ADR-0080): `accessible` y `exists` cubren «sin permiso» y «entidad borrada» sin exponer datos. La instantánea en PDF queda fuera de esta decisión.
4. **Los respaldos fiscales (tipo A) no admiten Nextcloud ni entidad.** Un enlace externo no garantiza la conservación que exige la normativa; esos archivos permanecen en R2.
5. **Modelo.** `Attachment` gana `kind` (`FILE | NEXTCLOUD | ENTITY`), `file` pasa a ser opcional y el destino externo se guarda en el mismo registro. Un solo modelo mantiene un único `AttachmentSerializer` y una lista unificada. Un `CheckConstraint` exige `file` si `kind=FILE` y lo prohíbe en los otros.
6. **Servicio único.** `core.services.attach(owner, items)` reemplaza los sitios de creación actuales. Corre dentro de la transacción del servicio que lo llama (I14: sin consultas en el serializer; el listado precarga `content_type` y usuario).
7. **Envío.** Los archivos van en multipart y las referencias en un manifiesto JSON dentro de la misma petición, para que subir y referenciar sean atómicos con el documento que se guarda.
8. **Respuesta.** `AttachmentSerializer` expone `kind` y un campo `target` (`{label, id}` para entidad; `{path, name}` para Nextcloud). Las filas de entidad se resuelven con `DocumentRef` en lote, no una consulta por fila.

## Fases

| Fase | Contenido | Cambia contrato |
|---|---|---|
| 0 | Este ADR y el contrato del componente | Sí (documentación) |
| 1 | `AttachmentField` y `AttachmentList` unificados con solo «archivo»; migrar consumidores A y B. Sin cambios en el servidor. | Sí |
| 2 | `Attachment.kind`, servicio `attach` y fuente `ENTITY` | Sí (modelo y API) |
| 3 | Fuente `NEXTCLOUD` (depende de #767) | Sí |

## Consecuencias

- La fase 1 reduce código y homogeneiza la interfaz sin riesgo de infraestructura, aunque #767 no llegue a hacerse.
- Fase 1 hecha (#768): `DocumentAttachmentDropzone`, `DesignFilesField` y `CommentAttachmentsView` se eliminaron; sus contratos quedan marcados como reemplazados. El clip del compositor de comentarios conserva su `<input hidden>` hasta la fase 2.
- `StatementImportModal` (tipo C) usa `AttachmentField` con solo `upload`, para conservar el aspecto; no es obligatorio para ese tipo.
- Las reglas de cada consumidor (por ejemplo los 10 MB y la cantidad máxima de archivos de los comentarios) siguen viniendo del consumidor, no del componente.
- Una referencia puede quedar rota (entidad borrada, archivo movido en Nextcloud): la fila se muestra como «no disponible» y se puede quitar.
- Quien ve un adjunto de entidad puede no tener permiso sobre ella; ve la fila sin datos del documento.
- **`AttachmentList` no usa `entity-view` (I13).** Una lista de adjuntos son pocas filas heterogéneas con acciones; no tiene columnas, orden, filtros, paginación ni modos tabla/tarjeta. `Attachment` tampoco es una entidad registrada (`core/apps.py`, T-101). Además, `components/shared` no puede importar `@/components/entity-view`, porque este ya importa `@/components/shared` y se crearía un ciclo (el test `import-cycles.contract` exige cero). Las guardas de I13 solo se activan en archivos de `entity-view` o que lo importen, y su ratchet solo cuenta `<table>`: no hace falta registrar ninguna excepción. Si algún día hay una pantalla de adjuntos con tabla, esa entidad se declarará con `defineEntity` en su feature.

## Alternativas consideradas

- **Un modelo por fuente** (`Attachment`, `NextcloudLink`, `EntityLink`): descartada; obliga a unir tres listas en cada consulta y a tres serializers.
- **Instantánea en PDF al adjuntar una entidad:** descartada por ahora; es más costosa y se puede sumar después como un cuarto `kind`.
- **Mantener cada consumidor con su control y añadir las fuentes una a una:** descartada; repite el trabajo en unos quince puntos.

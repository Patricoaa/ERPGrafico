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
5. **Modelo.** `Attachment` gana `kind`, `file` pasa a ser opcional y el destino externo se guarda en el mismo registro (`target_label` + `target_id`, el par de `DocumentRef`). Un solo modelo mantiene un único `AttachmentSerializer` y una lista unificada. Un `CheckConstraint` (`attachment_kind_fields_consistent`) exige `file` y prohíbe el destino si `kind=FILE`, y al revés si `kind=ENTITY`. La fase 2 define `FILE` y `ENTITY`; `NEXTCLOUD` se agregó en la fase 3 (`remote_file_id` + `remote_path`, ADR-0227).
6. **Servicio único.** `core.services.attachments.attach(owner, user, files=, entity_refs=)` es el punto de entrada para adjuntos nuevos. Corre dentro de la transacción del servicio que lo llama. Valida los archivos (tamaño y extensión) y, para cada referencia, que la etiqueta exista en el registro documental, que la entidad exista, que el usuario pueda verla y que no esté ya adjunta. En la fase 2 lo usan los comentarios; los demás sitios que crean archivos (`production/services.py`, `workflow/services.py`) siguen con `Attachment.objects.create` y `kind=FILE` por defecto, y se mueven al servicio en un cambio aparte.
7. **Envío.** Los archivos van en multipart y las referencias en un manifiesto JSON dentro de la misma petición, para que subir y referenciar sean atómicos con el documento que se guarda.
8. **Respuesta.** `AttachmentSerializer` y el serializer de comentarios exponen `kind` y `target` (`{label, id}` para entidad, `null` para archivo), sin consultas. La fila de una entidad muestra el identificador guardado al adjuntar (`original_filename`, p. ej. «OV-000007») y se abre con `DocumentRefLink`; el estado actual de la entidad, su permiso y si fue borrada se resuelven al abrirla, no en la lista. Una referencia no revela más que ese identificador a quien ve el comentario.

## Fases

| Fase | Contenido | Cambia contrato |
|---|---|---|
| 0 | Este ADR y el contrato del componente | Sí (documentación) |
| 1 | `AttachmentField` y `AttachmentList` unificados con solo «archivo»; migrar consumidores A y B. Sin cambios en el servidor. | Sí |
| 2 | `Attachment.kind`, servicio `attach` y fuente `ENTITY` (comentarios) | Sí (modelo y API) |
| 3 | Fuente `NEXTCLOUD` (depende de #767) | Sí |

## Consecuencias

- La fase 1 reduce código y homogeneiza la interfaz sin riesgo de infraestructura, aunque #767 no llegue a hacerse.
- Fase 1 hecha (#768): `DocumentAttachmentDropzone`, `DesignFilesField` y `CommentAttachmentsView` se eliminaron; sus contratos quedan marcados como reemplazados. El clip del compositor de comentarios conservó su `<input hidden>` en esa fase.
- Fase 2 hecha (#768): `Attachment.kind` y el servicio `attach`; los comentarios pueden adjuntar referencias vivas a entidades. El clip del compositor pasó a ser un menú «Desde este equipo» / «Documento del ERP».
- `StatementImportModal` (tipo C) usa `AttachmentField` con solo `upload`, para conservar el aspecto; no es obligatorio para ese tipo.
- Las reglas de cada consumidor (por ejemplo los 10 MB y la cantidad máxima de archivos de los comentarios) siguen viniendo del consumidor, no del componente.
- Una referencia puede quedar rota (entidad borrada, archivo movido en Nextcloud): la fila se muestra como «no disponible» y se puede quitar.
- Quien ve un adjunto de entidad puede no tener permiso sobre ella; ve la fila sin datos del documento.
- **`AttachmentList` no usa `entity-view` (I13).** Una lista de adjuntos son pocas filas heterogéneas con acciones; no tiene columnas, orden, filtros, paginación ni modos tabla/tarjeta. `Attachment` tampoco es una entidad registrada (`core/apps.py`, T-101). Además, `components/shared` no puede importar `@/components/entity-view`, porque este ya importa `@/components/shared` y se crearía un ciclo (el test `import-cycles.contract` exige cero). Las guardas de I13 solo se activan en archivos de `entity-view` o que lo importen, y su ratchet solo cuenta `<table>`: no hace falta registrar ninguna excepción. Si algún día hay una pantalla de adjuntos con tabla, esa entidad se declarará con `defineEntity` en su feature.

## Alternativas consideradas

- **Un modelo por fuente** (`Attachment`, `NextcloudLink`, `EntityLink`): descartada; obliga a unir tres listas en cada consulta y a tres serializers.
- **Instantánea en PDF al adjuntar una entidad:** descartada por ahora; es más costosa y se puede sumar después como un cuarto `kind`.
- **Mantener cada consumidor con su control y añadir las fuentes una a una:** descartada; repite el trabajo en unos quince puntos.

---
layer: 20-contracts
doc: component-attachment-field
status: beta
owner: frontend-team
last_review: 2026-12-15
stability: contract-changes-require-ADR
---

# AttachmentField y AttachmentList — consumidor único de adjuntos

Decisión: [ADR-0226](../10-architecture/adr/0226-consumidor-unico-de-adjuntos.md) (Proposed). Issue #768.
Import: `@/components/shared` (solo por barrel, I6).

> **Estado:** fases 1 y 2 implementadas (#768). `AttachmentField` ofrece `upload` y, si el consumidor inyecta
> `renderEntityPicker`, `entity`; `nextcloud` (fase 3, ADR-0227) se ofrece con `renderNextcloudPicker` + `nextcloudEnabled`. La fuente `entity` solo la usan hoy los comentarios (`CommentComposerForm`). `DocumentAttachmentDropzone`, `DesignFilesField` y `CommentAttachmentsView` ya se eliminaron.

## Cuándo usarlo

| Tipo | Ejemplos | Fuentes permitidas |
|---|---|---|
| **A.** Respaldo persistente de un documento | Adjunto del DTE, pago, factura mensual, cierre F29 | `["upload"]` |
| **B.** Archivo de trabajo | Prepress, evidencia de una tarea, comentarios | `["upload"]`, `["upload","nextcloud"]` o las tres |
| **C.** Entrada de datos que se lee y se descarta | Cartola bancaria, importaciones, logo, imagen de producto | No es obligatorio. La cartola (`StatementImportModal`) lo usa con `sources={["upload"]}` solo por homogeneidad visual. |

Los tipos A nunca admiten `nextcloud` ni `entity`: son respaldos fiscales y deben quedar en R2.

## Valor

Unión discriminada validada con Zod; el tipo TypeScript es `z.infer` del esquema (I9).

```ts
type AttachmentValue =
  | { kind: "upload"; file: File }
  | { kind: "nextcloud"; fileId: number; path: string; name: string; size?: number | null }
  | { kind: "entity"; label: string; id: number }
```

Helpers exportados junto al componente (`attachment-value.ts`): `uploadValues(file | File[] | null)`, `uploadedFiles(value)`, `firstUploadedFile(value)`, `isDteAttachmentRequired(dteType, isPending?)` y `DTE_ATTACHMENT_ACCEPT`. Un consumidor de un solo archivo mantiene su estado `File | null` y adapta en el borde: `value={uploadValues(file)}` y `onChange={(v) => setFile(firstUploadedFile(v))}`.

## `AttachmentField`

Un botón «Adjuntar» con menú de fuentes y una zona de arrastrar y soltar (que cubre la fuente `upload`).

| prop | tipo | requerido | notas |
|---|---|---|---|
| `value` | `AttachmentValue[]` | ✅ | Elementos nuevos, aún sin guardar. |
| `onChange` | `(value: AttachmentValue[]) => void` | ✅ | |
| `renderNextcloudPicker` / `nextcloudEnabled` | `(args) => ReactNode` / `boolean` |  | Explorador inyectado (como `renderEntityPicker`) y estado de la integración. |
| `sources` | `("upload" \| "nextcloud" \| "entity")[]` | ✅ | Con una sola fuente no se dibuja el menú. |
| `multiple` | `boolean` | ❌ | Por defecto `false`: un nuevo valor reemplaza al anterior. |
| `accept` | `string` | ❌ | Solo aplica a `upload`. |
| `maxFiles` / `maxSizeMb` | `number` | ❌ | Reglas del consumidor, no del componente. |
| `renderEntityPicker` | `({ onPick, trigger }) => ReactNode` | ❌ | Selector de la fuente `entity`, inyectado porque `components/shared` no puede importar `components/selectors` (ciclo). Se pasa `<EntityReferencePicker onPick trigger />`. Sin él, `entity` no se ofrece. |
| `label` / `required` / `disabled` | | ❌ | Se muestra con `LabeledContainer`, como el resto de los campos. |
| `error` | `string` | ❌ | Error externo (react-hook-form). Los rechazos por tamaño o cantidad se muestran en el mismo lugar. |

Reglas:

- Una fuente deshabilitada o no configurada en el entorno **no aparece** en el menú. Sin Nextcloud configurado, `["upload","nextcloud"]` se comporta como `["upload"]`.
- Las filas elegidas se dibujan con `AttachmentList density="compact"`. Con `multiple` falso, elegir otro archivo reemplaza al anterior y la zona de arrastrar se oculta mientras haya uno.
- La fuente `entity` usa `EntityReferencePicker` (`components/selectors/`), que busca con la búsqueda universal y respeta el permiso de lectura de cada tipo; no hay buscador propio. Una entidad ya adjunta no se repite.
- La fuente `nextcloud` abre el explorador de Nextcloud en un modal (`NextcloudFilePickerModal`, inyectado con `renderNextcloudPicker`; ADR-0227). Solo se ofrece con `nextcloudEnabled` (de `useNextcloudStatus`). Guarda una referencia (`fileid` + ruta), no una copia. La configuración vive en Configuración global → Integraciones → Nextcloud (ADR-0198).
- Las reglas de validación (tamaño, extensiones, cantidad) las declara el consumidor; el componente solo las aplica y muestra el error en línea.
- Estados: `loading` (esqueleto), `empty` (zona vacía) y `error` (toast) según I8.

## `AttachmentList`

Único renderizador de adjuntos ya guardados. Sustituye a las listas propias de `PrepressStep`, `TaskActionCard`, `DesignFilesField` y `CommentAttachmentsView`. No usa `entity-view` (ADR-0226, Consecuencias).

`AttachmentRow`: `{ id, name, size?, uploadedAt?, userName?, href?, icon?, nameSlot? }`. `nameSlot` reemplaza al nombre (p. ej. un `DocumentRefLink` a la ficha de una entidad). `size` admite bytes o un texto ya formateado (`file_size_formatted` de la API).

| prop | tipo | requerido |
|---|---|---|
| `attachments` | `AttachmentRow[]` | ✅ |
| `onOpen` | `(row) => void` (descarga con lógica propia; sin `href`) | ❌ |
| `onRemove` | `(row) => void` | ❌ |
| `openingId` / `removingId` | `AttachmentRow["id"] \| null` | ❌ |
| `density` | `"grid" \| "compact"` | ❌ (`grid`; `compact` para rails estrechos como el de comentarios) |
| `label` | `string` (nombre accesible de la lista) | ❌ |
| `hideWhenEmpty` | `boolean` (sin filas no dibuja nada) | ❌ |

Una fila por `kind`:

| `kind` | Icono y texto | Acción de abrir |
|---|---|---|
| `FILE` | Tipo de archivo, nombre, tamaño, fecha | URL firmada, como hoy |
| `NEXTCLOUD` | Nombre y ruta | Cliente local (`nc://`) con el navegador como alternativa (#767) |
| `ENTITY` | `DocumentRef`: identificador, título, estado | Panel de documentos (ADR-0168) |

- Referencia rota (`exists=false`) o sin permiso (`accessible=false`): la fila se muestra como «no disponible» o «sin acceso», sin datos del documento, y se puede quitar.
- El borrado quita el adjunto; nunca borra la entidad ni el archivo de Nextcloud.

## Servidor

Ver ADR-0226 §5–8: `Attachment.kind` (`FILE | ENTITY`), `core.services.attachments.attach(owner, user, files=, entity_refs=)` y `kind` + `target` en `AttachmentSerializer` y en los adjuntos de comentarios. La API de comentarios acepta `entity_refs` (lista de `"app.model:id"`) junto a `files`; ambos comparten el tope de 5 adjuntos. La fila de una entidad muestra el identificador guardado al adjuntar; no se consulta la entidad al listar (I14).

## Fuera de este contrato

`DocumentAttachmentDropzone`, `DesignFilesField` y `CommentAttachmentsView` se eliminaron en la fase 1. El clip del compositor de comentarios (`CommentComposerForm`) es el disparador de un menú «Desde este equipo» / «Documento del ERP», con su propio `<input hidden>` y su lista compacta: es una superficie de rail, no un campo de formulario, y usa los mismos `AttachmentValue`, `AttachmentList` y `EntityReferencePicker`.

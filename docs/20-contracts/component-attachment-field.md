---
layer: 20-contracts
doc: component-attachment-field
status: proposed
owner: frontend-team
last_review: 2026-12-15
stability: contract-changes-require-ADR
---

# AttachmentField y AttachmentList — consumidor único de adjuntos

Decisión: [ADR-0226](../10-architecture/adr/0226-consumidor-unico-de-adjuntos.md) (Proposed). Issue #768.
Import: `@/components/shared` (solo por barrel, I6).

> **Estado:** contrato propuesto. `AttachmentField` no existe todavía; hoy se usan `DocumentAttachmentDropzone` y
> `DesignFilesField`. `AttachmentList` existe pero no tiene consumidores (ver
> [component-contracts.md](./component-contracts.md)). Este documento pasa a `active` cuando se mergee la fase 1.

## Cuándo usarlo

| Tipo | Ejemplos | Fuentes permitidas |
|---|---|---|
| **A.** Respaldo persistente de un documento | Adjunto del DTE, pago, factura mensual, cierre F29 | `["upload"]` |
| **B.** Archivo de trabajo | Prepress, evidencia de una tarea, comentarios | `["upload"]`, `["upload","nextcloud"]` o las tres |
| **C.** Entrada de datos que se lee y se descarta | Cartola bancaria, importaciones, logo, imagen de producto | **No usa este componente** |

Los tipos A nunca admiten `nextcloud` ni `entity`: son respaldos fiscales y deben quedar en R2.

## Valor

Unión discriminada validada con Zod; el tipo TypeScript es `z.infer` del esquema (I9).

```ts
type AttachmentValue =
  | { kind: "upload"; file: File }
  | { kind: "nextcloud"; fileId: string; path: string; name: string }
  | { kind: "entity"; label: string; id: number }
```

## `AttachmentField`

Un botón «Adjuntar» con menú de fuentes y una zona de arrastrar y soltar (que cubre la fuente `upload`).

| prop | tipo | requerido | notas |
|---|---|---|---|
| `value` | `AttachmentValue[]` | ✅ | Elementos nuevos, aún sin guardar. |
| `onChange` | `(value: AttachmentValue[]) => void` | ✅ | |
| `sources` | `("upload" \| "nextcloud" \| "entity")[]` | ✅ | Con una sola fuente no se dibuja el menú. |
| `multiple` | `boolean` | ❌ | Por defecto `false`: un nuevo valor reemplaza al anterior. |
| `accept` | `string` | ❌ | Solo aplica a `upload`. |
| `maxFiles` / `maxSizeMb` | `number` | ❌ | Reglas del consumidor, no del componente. |
| `entityTypes` | `string[]` | ❌ | `label` de los tipos que puede elegir la fuente `entity`. Sin él, los tipos con permiso de lectura. |
| `label` / `required` / `disabled` | | ❌ | Se muestra con `LabeledContainer`, como el resto de los campos. |

Reglas:

- Una fuente deshabilitada o no configurada en el entorno **no aparece** en el menú. Sin Nextcloud configurado, `["upload","nextcloud"]` se comporta como `["upload"]`.
- La fuente `entity` usa los selectores de `components/selectors/` y el `DocumentTypeRegistry`; no lleva su propio buscador.
- La fuente `nextcloud` abre el explorador incrustado de #767 en un modal (ADR-0198 para la configuración).
- Las reglas de validación (tamaño, extensiones, cantidad) las declara el consumidor; el componente solo las aplica y muestra el error en línea.
- Estados: `loading` (esqueleto), `empty` (zona vacía) y `error` (toast) según I8.

## `AttachmentList`

Único renderizador de adjuntos ya guardados. Sustituye a las listas propias de `PrepressStep`, `TaskActionCard`, `DesignFilesField` y `CommentAttachmentsView`. No usa `entity-view` (ADR-0226, Consecuencias).

| prop | tipo | requerido |
|---|---|---|
| `attachments` | `Attachment[]` | ✅ |
| `onDelete` | `(id: number) => void` | ❌ |
| `isDeleting` | `number \| null` | ❌ |
| `density` | `"grid" \| "compact"` | ❌ (`grid`; `compact` para rails estrechos como el de comentarios) |

Una fila por `kind`:

| `kind` | Icono y texto | Acción de abrir |
|---|---|---|
| `FILE` | Tipo de archivo, nombre, tamaño, fecha | URL firmada, como hoy |
| `NEXTCLOUD` | Nombre y ruta | Cliente local (`nc://`) con el navegador como alternativa (#767) |
| `ENTITY` | `DocumentRef`: identificador, título, estado | Panel de documentos (ADR-0168) |

- Referencia rota (`exists=false`) o sin permiso (`accessible=false`): la fila se muestra como «no disponible» o «sin acceso», sin datos del documento, y se puede quitar.
- El borrado quita el adjunto; nunca borra la entidad ni el archivo de Nextcloud.

## Servidor

Ver ADR-0226 §5–8: `Attachment.kind`, `core.services.attach(owner, items)` y `AttachmentSerializer` con `kind` y `target`. La lista precarga `content_type` y usuario y resuelve los `DocumentRef` en lote (I14).

## Fuera de este contrato

`DocumentAttachmentDropzone` (un archivo) y `DesignFilesField` (varios) se retiran al terminar la fase 1.

import { z } from "zod"

/**
 * Valor de un adjunto aún sin guardar (ADR-0226, contrato component-attachment-field.md).
 * Unión discriminada por `kind`; el tipo TypeScript es `z.infer` del esquema.
 */
export const attachmentValueSchema = z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("upload"), file: z.instanceof(File) }),
    z.object({ kind: z.literal("nextcloud"), fileId: z.number(), path: z.string(), name: z.string(), size: z.number().nullable().optional() }),
    z.object({ kind: z.literal("entity"), label: z.string(), id: z.number(), display: z.string().optional() }),
])

export type AttachmentValue = z.infer<typeof attachmentValueSchema>
export type AttachmentSource = AttachmentValue["kind"]

/** Envuelve un archivo (o una lista) como valores `upload`. `null` y `undefined` dan lista vacía. */
export function uploadValues(files: File | readonly File[] | null | undefined): AttachmentValue[] {
    if (!files) return []
    const list = files instanceof File ? [files] : files
    return list.map((file) => ({ kind: "upload", file }))
}

/** Archivos subidos del valor, en orden. Ignora las referencias (Nextcloud, entidad). */
export function uploadedFiles(value: readonly AttachmentValue[]): File[] {
    return value.flatMap((item) => (item.kind === "upload" ? [item.file] : []))
}

/** Primer archivo subido, o `null`. Para consumidores de un solo archivo. */
export function firstUploadedFile(value: readonly AttachmentValue[]): File | null {
    return uploadedFiles(value)[0] ?? null
}

/** Extensiones por defecto de los respaldos de documentos tributarios. */
export const DTE_ATTACHMENT_ACCEPT = ".pdf,.xml,image/*"

/** Un adjunto de DTE es obligatorio salvo en boletas, sin tipo o con el documento pendiente. */
export function isDteAttachmentRequired(dteType: string | undefined, isPending = false): boolean {
    return !!dteType && dteType !== "BOLETA" && dteType !== "NONE" && !isPending
}

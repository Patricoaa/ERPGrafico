import * as z from "zod"

/** Área operativa (ADR-0083): agrupa los relacionados en el orden del ciclo. */
export const DOCUMENT_DOMAINS = [
    "origin", "billing", "production", "logistics", "treasury", "accounting", "capital", "hr", "contacts", "other",
] as const
export const documentDomainSchema = z.enum(DOCUMENT_DOMAINS)
export type DocumentDomain = z.infer<typeof documentDomainSchema>

/** DocumentRef — contrato document-relations.md (ADR-0080). */
export const documentRefSchema = z.object({
    label: z.string(),
    id: z.number(),
    display_id: z.string(),
    title: z.string(),
    icon: z.string().nullable(),
    domain: documentDomainSchema.catch("other"),
    status: z.string().nullable(),
    /** Importe del documento (total, monto del pago…); null si no aplica. ADR-0083. */
    amount: z.union([z.string(), z.number()]).nullable().catch(null),
    /** Texto breve que distingue al documento ("Transferencia · ref. 123"). ADR-0083. */
    detail: z.string().nullable().catch(null),
    status_display: z.string().nullable(),
    date: z.string().nullable(),
    partner_name: z.string().nullable(),
    /** Registro que abre el enlace (ADR-0168): el propio documento o el que declara `open_as`. */
    open: z.object({ label: z.string(), id: z.number() }).nullable().catch(null),
    accessible: z.boolean(),
    exists: z.boolean(),
})
export type DocumentRef = z.infer<typeof documentRefSchema>

export const documentSemanticSchema = z.enum([
    "derivation", "fulfillment", "settlement", "posting", "correction", "reference", "association",
])
export type DocumentSemantic = z.infer<typeof documentSemanticSchema>

export const documentLinkSchema = z.object({
    semantic: documentSemanticSchema,
    direction: z.enum(["outgoing", "incoming"]),
    role: z.string(),
    target: documentRefSchema,
    amount: z.union([z.string(), z.number()]).nullable(),
    quantity: z.union([z.string(), z.number()]).nullable(),
    is_dependency: z.boolean(),
})
export type DocumentLink = z.infer<typeof documentLinkSchema>

export const documentWindowSchema = z.enum(["recent", "all"])
export type DocumentWindow = z.infer<typeof documentWindowSchema>

export const documentRelationsSchema = z.object({
    document: documentRefSchema,
    relations: z.array(documentLinkSchema),
    unresolved: z.array(z.object({
        label: z.string(),
        id: z.union([z.string(), z.number()]),
        role: z.string(),
        reason: z.string(),
    })),
    /** Vínculos ocultos por la ventana reciente, por área (ADR-0155). */
    hidden: z.record(z.string(), z.number()).catch({}),
    window: documentWindowSchema.catch("all"),
})
export type DocumentRelations = z.infer<typeof documentRelationsSchema>

export interface DocumentRelationsFilters {
    semantic?: DocumentSemantic
    direction?: "outgoing" | "incoming"
    window?: DocumentWindow
}

import * as z from "zod"

/** Texto fijo: que no empuje totales y firmas a otra hoja (ADR-0169 §6). */
export const TERMS_MAX = 600

/** Empresa → Documentos (ADR-0169 §5). Los límites siguen al modelo `DocumentSettings`. */
export const documentSettingsSchema = z.object({
    template: z.enum(["sobria", "corporativa", "clasica", "tecnica"]),
    paper_size: z.enum(["letter", "a4", "legal"]),
    footer_text: z.string().max(300, "Máximo 300 caracteres"),
    sale_order_terms: z.string().max(TERMS_MAX, `Máximo ${TERMS_MAX} caracteres`),
    purchase_order_terms: z.string().max(TERMS_MAX, `Máximo ${TERMS_MAX} caracteres`),
    work_order_terms: z.string().max(TERMS_MAX, `Máximo ${TERMS_MAX} caracteres`),
})

export type DocumentSettingsFormValues = z.infer<typeof documentSettingsSchema>

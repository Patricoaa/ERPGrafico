import * as z from "zod"

/** Empresa → Documentos (ADR-0169 §5). Los límites siguen al modelo `DocumentSettings`. */
export const documentSettingsSchema = z.object({
    template: z.enum(["sobria", "corporativa", "clasica", "tecnica"]),
    paper_size: z.enum(["letter", "a4", "legal"]),
    footer_text: z.string().max(300, "Máximo 300 caracteres"),
})

export type DocumentSettingsFormValues = z.infer<typeof documentSettingsSchema>

import * as z from "zod"

export const attributeSchema = z.object({
    name: z.string().min(1, "El nombre es requerido"),
    values: z.array(z.string()),
})

export type AttributeFormValues = z.infer<typeof attributeSchema>

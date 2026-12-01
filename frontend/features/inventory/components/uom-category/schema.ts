import * as z from "zod"

export const uomCategorySchema = z.object({
    name: z.string().min(1, "El nombre es requerido"),
})

export type UoMCategoryFormValues = z.infer<typeof uomCategorySchema>

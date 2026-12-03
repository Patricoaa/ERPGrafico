import * as z from "zod"

export const categorySchema = z.object({
    name: z.string().min(1, "El nombre es requerido"),
    prefix: z.string().max(10, "El prefijo no puede exceder 10 caracteres").optional().nullable(),
    icon: z.string().min(1, "El icono es requerido"),
    parent: z.string().optional(),
    has_custom_accounting: z.boolean().optional(),
    asset_account: z.string().optional().nullable(),
    income_account: z.string().optional().nullable(),
    expense_account: z.string().optional().nullable(),
})

export type CategoryFormValues = z.infer<typeof categorySchema>

export const CATEGORY_FORM_FIELDS = ["name", "prefix", "icon", "parent", "has_custom_accounting", "asset_account", "income_account", "expense_account"] as const satisfies readonly (keyof CategoryFormValues)[]

import * as z from "zod"

export const warehouseSchema = z.object({
    name: z.string().min(1, "El nombre es requerido"),
    code: z.string().min(1, "El código es requerido"),
    address: z.string().optional(),
})

export type WarehouseFormValues = z.infer<typeof warehouseSchema>

export const WAREHOUSE_FORM_FIELDS = ["name", "code", "address"] as const satisfies readonly (keyof WarehouseFormValues)[]

import * as z from "zod"

export const deviceSchema = z.object({
    name: z.string().min(1, "El nombre es requerido"),
    provider: z.string().min(1, "El proveedor es requerido"),
    serial_number: z.string().min(1, "El número de serie es requerido"),
    model: z.string().optional(),
    supported_payment_methods: z.array(z.string()).optional(),
})

export type DeviceFormValues = z.infer<typeof deviceSchema>

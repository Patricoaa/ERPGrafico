import * as z from "zod"

export const vatRatesSchema = z.object({
    default_vat_rate: z.number("Ingrese la tasa de IVA").min(0, "La tasa va de 0 a 100").max(100, "La tasa va de 0 a 100"),
})

export type VatRatesFormValues = z.infer<typeof vatRatesSchema>

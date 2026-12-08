import * as z from "zod"

/** API key de TUU de un proveedor. Es de solo escritura: nunca se precarga. */
export const tuuApiKeySchema = z.object({
    provider_id: z.string().min(1, "Seleccione un proveedor"),
    api_key: z.string().trim().min(1, "Ingrese la API key"),
})

export type TuuApiKeyFormValues = z.infer<typeof tuuApiKeySchema>

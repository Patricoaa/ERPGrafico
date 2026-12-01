import * as z from "zod"

export const groupSchema = z.object({
    name: z.string().min(2, "El nombre debe tener al menos 2 caracteres"),
})

export type GroupFormValues = z.infer<typeof groupSchema>

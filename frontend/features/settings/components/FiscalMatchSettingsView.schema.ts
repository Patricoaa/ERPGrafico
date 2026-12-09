import * as z from "zod"

/** Ajustes del Cuadre (ADR-0138, autosave). Se guardan en la configuración RCV, solo estos campos. */
export const fiscalMatchSettingsSchema = z.object({
    /** Los documentos anteriores no se evalúan. */
    fiscal_match_start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida").nullable(),
    terminal_match_window_minutes: z
        .number({ error: "Ingrese un número" })
        .int("Debe ser un número entero")
        .min(1, "Entre 1 y 240")
        .max(240, "Entre 1 y 240"),
})

export type FiscalMatchSettingsFormValues = z.infer<typeof fiscalMatchSettingsSchema>

/** Gate for autosave: first issue message when invalid, otherwise `true`. */
export function validateFiscalMatchSettings(values: FiscalMatchSettingsFormValues): true | string {
    const result = fiscalMatchSettingsSchema.safeParse(values)
    return result.success ? true : result.error.issues[0]?.message ?? "Revise los valores ingresados."
}

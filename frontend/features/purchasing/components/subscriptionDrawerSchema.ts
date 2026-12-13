import * as z from "zod"

export const RECURRENCE_OPTIONS = [
    { label: "Semanal", value: "WEEKLY" },
    { label: "Mensual", value: "MONTHLY" },
    { label: "Trimestral", value: "QUARTERLY" },
    { label: "Semestral", value: "SEMIANNUAL" },
    { label: "Anual", value: "ANNUAL" },
] as const

const recurrence = z.enum(["WEEKLY", "MONTHLY", "QUARTERLY", "SEMIANNUAL", "ANNUAL"])

/** Contrato recurrente (ADR-0215): con quién, cuánto, cada cuánto y desde cuándo. */
export const subscriptionSchema = z
    .object({
        product: z.string().min(1, "Elige el servicio contratado"),
        supplier: z.string().min(1, "Elige el proveedor"),
        start_date: z.string().min(1, "Indica desde cuándo rige"),
        end_date: z.string().nullable(),
        amount: z.number().min(0, "El monto no puede ser negativo"),
        is_variable_amount: z.boolean(),
        recurrence_period: recurrence,
        payment_day_type: z.enum(["INTERVAL", "FIXED_DAY"]).nullable(),
        payment_day: z.number().int().min(1).max(31).nullable(),
        payment_interval_days: z.number().int().min(1).nullable(),
        renewal_notice_days: z.number().int().min(0),
        default_invoice_type: z.enum(["FACTURA", "BOLETA"]).nullable(),
        notes: z.string(),
    })
    .superRefine((v, ctx) => {
        if (v.payment_day_type === "FIXED_DAY" && !v.payment_day) {
            ctx.addIssue({ code: "custom", path: ["payment_day"], message: "Indica el día de pago" })
        }
        if (v.payment_day_type === "INTERVAL" && !v.payment_interval_days) {
            ctx.addIssue({ code: "custom", path: ["payment_interval_days"], message: "Indica cada cuántos días" })
        }
        if (!v.is_variable_amount && v.amount <= 0) {
            ctx.addIssue({ code: "custom", path: ["amount"], message: "Indica el monto neto, o marca el monto como variable" })
        }
        if (v.end_date && v.end_date < v.start_date) {
            ctx.addIssue({ code: "custom", path: ["end_date"], message: "El término no puede ser anterior al inicio" })
        }
    })

export type SubscriptionFormValues = z.infer<typeof subscriptionSchema>

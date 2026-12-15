import * as z from "zod"
import type { ResolveReversedSalePayload, TerminalSettlementManualPayload } from "../types"

/** Confirm a settlement: the deposit method; empty means the provider's default deposit account. */
export const confirmSettlementSchema = z.object({
    payment_method: z.string(),
})

export type ConfirmSettlementFormValues = z.infer<typeof confirmSettlementSchema>

export function toPaymentMethodId(values: ConfirmSettlementFormValues): number | null {
    return values.payment_method ? Number(values.payment_method) : null
}

/** Manual settlement: provider, deposit date, covered sales and, optionally, the total commission. */
export const manualSettlementSchema = z.object({
    provider: z.string().min(1, "Elija el proveedor"),
    settlement_date: z.string().min(1, "Indique la fecha del depósito"),
    sales: z.array(z.number()).min(1, "Seleccione al menos una venta"),
    commission_amount: z
        .string()
        .refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) >= 0), "Monto entero no negativo"),
    notes: z.string(),
})

export type ManualSettlementFormValues = z.infer<typeof manualSettlementSchema>

export function toManualSettlementPayload(values: ManualSettlementFormValues): TerminalSettlementManualPayload {
    return {
        provider: Number(values.provider),
        settlement_date: values.settlement_date,
        sales: values.sales,
        commission_amount: values.commission_amount === "" ? null : Number(values.commission_amount),
        notes: values.notes,
    }
}

/** Venta anulada descontada por TUU: abono donde se descontó, monto (vacío = el bruto) y notas. */
export const resolveReversedSaleSchema = z.object({
    applied_settlement: z.string().min(1, "Elija el abono donde TUU lo descontó"),
    amount: z
        .string()
        .refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) > 0), "Monto entero positivo"),
    notes: z.string(),
})

export type ResolveReversedSaleFormValues = z.infer<typeof resolveReversedSaleSchema>

export function toResolveReversedSalePayload(values: ResolveReversedSaleFormValues): ResolveReversedSalePayload {
    return {
        applied_settlement: Number(values.applied_settlement),
        amount: values.amount === "" ? null : Number(values.amount),
        notes: values.notes,
    }
}

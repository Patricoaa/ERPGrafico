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

const wholeAmount = (min: number, message: string) =>
    z.string().refine((v) => /^\d+$/.test(v) && Number(v) >= min, message)

/**
 * Factura mensual de comisiones (fase 4): el mes elige los abonos (por fecha de abono) y el
 * neto e IVA se copian del DTE, que manda sobre lo que TUU descontó.
 */
export const commissionInvoiceSchema = z.object({
    provider: z.string().min(1, "Elija el proveedor"),
    year: z.string().min(1, "Elija el año"),
    month: z.string().min(1, "Elija el mes"),
    number: z.string().trim().min(1, "Indique el folio del DTE"),
    date: z.string().min(1, "Indique la fecha de emisión"),
    total_net: wholeAmount(1, "Neto entero positivo"),
    total_tax: wholeAmount(0, "IVA entero no negativo"),
    document_attachment: z.custom<File | null>(
        (v) => typeof File !== "undefined" && v instanceof File,
        "Adjunte el DTE",
    ),
})

export type CommissionInvoiceFormValues = z.infer<typeof commissionInvoiceSchema>

export function toCommissionInvoiceFormData(values: CommissionInvoiceFormValues): FormData {
    const data = new FormData()
    data.append("provider", values.provider)
    data.append("year", values.year)
    data.append("month", values.month)
    data.append("number", values.number.trim())
    data.append("date", values.date)
    data.append("total_net", values.total_net)
    data.append("total_tax", values.total_tax)
    if (values.document_attachment) data.append("document_attachment", values.document_attachment)
    return data
}

import { paymentPartError, paymentPartsPayload, type PaymentAllocation, type PaymentData } from "@/features/treasury"

const partsOf = (payment: PaymentData): PaymentAllocation[] =>
    (payment.payments ?? [{ ...payment, method: payment.method ?? "" }]).filter((p) => p.amount > 0)

/** Campos de pago del registro de una OC. Sin monto, la orden queda a crédito. */
export function purchasePaymentFields(payment: PaymentData): Record<string, string> {
    const parts = partsOf(payment)
    if (parts.length === 0) return { payment_method: "CREDIT", amount: "0" }

    const [first] = parts
    const fields: Record<string, string> = {
        payment_method: first.method,
        amount: parts.reduce((sum, p) => sum + p.amount, 0).toString(),
        payment_is_pending: (first.isPending ?? false).toString(),
        payment_type: "OUTBOUND",
    }
    const payload = paymentPartsPayload(parts)
    if (payload.length > 1) return { ...fields, payments: JSON.stringify(payload) }

    const { method: _method, amount: _amount, is_pending: _pending, ...details } = payload[0]
    for (const [key, value] of Object.entries(details)) {
        if (value !== null && value !== undefined) fields[key] = String(value)
    }
    return fields
}

/** Lo que falta para registrar el pago, o `null`. */
export function purchasePaymentError(payment: PaymentData): string | null {
    const parts = partsOf(payment)
    for (const [i, part] of parts.entries()) {
        const error = paymentPartError(part)
        if (error) return parts.length > 1 ? `Pago #${i + 1}: ${error}` : error.charAt(0).toUpperCase() + error.slice(1)
    }
    return null
}

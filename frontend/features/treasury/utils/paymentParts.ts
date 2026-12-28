import type { PaymentAllocation } from "../components/PaymentMethodSelector"

/** Partes de un pago con los nombres que lee el servidor (`payments`). Las que no tienen monto se omiten. */
export function paymentPartsPayload(parts: PaymentAllocation[]) {
    return parts.filter((p) => p.amount > 0).map((p) => ({
        method: p.method,
        amount: p.amount,
        payment_method_id: p.paymentMethodId,
        treasury_account_id: p.treasuryAccountId,
        is_pending: p.isPending ?? false,
        ...(p.method === "CHECK" && {
            check_number: p.checkNumber,
            check_bank_id: p.checkBankId,
            ...(p.checkDueDate && { check_due_date: p.checkDueDate }),
        }),
        ...(p.method === "CREDIT_CARD" && { installments: p.installments ?? 1 }),
    }))
}

/** Lo que falta para registrar una parte, en minúscula para anteponer «Pago #n:»; `null` si está completa. */
export function paymentPartError(part: PaymentAllocation): string | null {
    if (!part.method) return "debe seleccionar un método de pago."
    if (part.method !== "CREDIT_BALANCE" && !part.treasuryAccountId) return "debe seleccionar una cuenta."
    if (part.method === "CHECK") {
        if (!part.checkNumber) return "debe ingresar el N° de Cheque."
        if (!part.checkBankId) return "debe seleccionar el banco del cheque."
    }
    return null
}

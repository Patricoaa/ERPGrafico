import type { PaymentAllocation, PaymentData } from '@/features/treasury'

type NotePaymentPart = Pick<PaymentAllocation, 'amount' | 'treasuryAccountId' | 'paymentMethodId'
    | 'isPending' | 'checkNumber' | 'checkBankId' | 'checkDueDate' | 'installments'> & { method: string }

/** Partes con monto del pago: una, varias (modo múltiple) o ninguna si la nota queda pendiente. */
export function notePaymentParts(payment: PaymentData): NotePaymentPart[] {
    const parts = payment.payments ?? [{ ...payment, method: payment.method ?? '' }]
    return parts.filter((part) => part.method !== '' && part.amount > 0)
}

/** Primer dato que falta para registrar el pago, o `null`. */
export function notePaymentError(payment: PaymentData): string | null {
    for (const part of notePaymentParts(payment)) {
        if (part.method === 'CHECK') {
            if (!part.checkNumber) return 'Ingrese el número del cheque.'
            if (!part.checkBankId) return 'Seleccione el banco del cheque.'
        }
        if (part.method !== 'CREDIT_BALANCE' && !part.treasuryAccountId) return 'Seleccione la cuenta del pago.'
    }
    return null
}

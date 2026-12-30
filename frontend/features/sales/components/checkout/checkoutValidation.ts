import { siiRegistrationError, type DteClass } from "@/lib/dte"
import { lineFulfillmentMode } from "@/lib/manufacturing-mode"
import type { CheckoutDeliveryData, CheckoutDTEData, CheckoutPaymentData, SaleOrderLine } from "../../types"
import { immediateLinesPayload } from "./partialDelivery"

export type CheckoutStepId = "customer" | "dte" | "manufacturing" | "delivery" | "payment"

/** Lo que el asistente sabe de la venta y necesita para dejar pasar cada paso. */
export interface CheckoutDraft {
    lines: SaleOrderLine[]
    isSavedOrder: boolean
    customerId: string
    isDefaultCustomer: boolean
    dteData: CheckoutDTEData
    isFolioValid: boolean
    isPeriodValid: boolean
    deliveryData: CheckoutDeliveryData
    paymentData: CheckoutPaymentData
}

const isWorkshopLine = (line: SaleOrderLine) => lineFulfillmentMode(line) === "WORKSHOP"

function customerError({ customerId, isDefaultCustomer, lines }: CheckoutDraft): string | null {
    if (!customerId) return "Debe seleccionar un cliente para continuar."
    if (isDefaultCustomer && lines.some(isWorkshopLine)) {
        return "No se puede utilizar el cliente por defecto para productos que van al taller."
    }
    return null
}

function dteError({ dteData, isFolioValid, isPeriodValid }: CheckoutDraft): string | null {
    const { type, isPending, pickedFiscalMatchId, date } = dteData
    const siiError = siiRegistrationError({ dteClass: type as DteClass, isPending, pickedFiscalMatchId }, "sale", isPeriodValid)
    if (siiError) return siiError
    if (!pickedFiscalMatchId && !isPending && date && !isPeriodValid) {
        return "No se puede continuar. El periodo ya se encuentra cerrado."
    }
    if (!isFolioValid && !isPending) return "El número de folio ya ha sido utilizado. Ingrese uno válido para continuar."
    return null
}

function manufacturingError({ lines, isDefaultCustomer }: CheckoutDraft): string | null {
    const pending = lines.filter((line) => isWorkshopLine(line) && !line.manufacturing_data)
    if (pending.length > 0) return `Tiene ${pending.length} productos sin configurar detalles de fabricación.`
    // Agregar etapas aquí puede mandar una línea al taller después del paso del cliente.
    if (isDefaultCustomer && lines.some(isWorkshopLine)) {
        return "Hay productos que van al taller: vuelva al paso Cliente y elija un cliente distinto del cliente por defecto."
    }
    return null
}

function deliveryError({ lines, isSavedOrder, deliveryData }: CheckoutDraft): string | null {
    const { type, date, partialQuantities } = deliveryData
    if (!date && lines.every((line) => line.product_type === "SERVICE")) {
        return "Debe seleccionar una fecha de cumplimiento para continuar."
    }
    if (!date && (type === "SCHEDULED" || type === "PARTIAL")) {
        return "Debe seleccionar una fecha de entrega para continuar."
    }
    if (type === "PARTIAL" && immediateLinesPayload(partialQuantities, lines, isSavedOrder).length === 0) {
        return "Debe especificar al menos una cantidad a despachar inmediatamente."
    }
    return null
}

const isCreditMethod = (method: string | null) => method === "CREDIT" || method === "CREDIT_BALANCE"

function paymentError({ paymentData }: CheckoutDraft): string | null {
    const { payments, method, amount, treasuryAccountId, checkNumber, checkBankId } = paymentData
    if (!payments?.length) {
        if (!method) return "Debe seleccionar un método de pago."
        if (amount > 0 && !isCreditMethod(method) && !treasuryAccountId) return "Debe seleccionar una cuenta de destino."
        if (amount > 0 && method === "CHECK" && !checkNumber) return "Debe ingresar el N° de Cheque para registrar el pago."
        if (amount > 0 && method === "CHECK" && !checkBankId) return "Debe seleccionar el banco emisor del cheque."
        return null
    }
    if (payments.length < 2) return "Seleccione al menos 2 formas de pago o use un único método."
    for (const [i, p] of payments.entries()) {
        const at = `Pago #${i + 1}`
        if (!p.method) return `${at}: método no especificado.`
        if (!isCreditMethod(p.method) && !p.treasuryAccountId && !p.checkNumber) return `${at}: debe seleccionar una cuenta de destino.`
        if (p.method === "CHECK" && p.amount > 0 && !p.checkNumber) return `${at}: debe ingresar el N° de Cheque.`
        if (p.method === "CHECK" && p.amount > 0 && !p.checkBankId) return `${at}: debe seleccionar el banco emisor.`
    }
    return null
}

const STEP_ERRORS: Record<CheckoutStepId, (draft: CheckoutDraft) => string | null> = {
    customer: customerError,
    dte: dteError,
    manufacturing: manufacturingError,
    delivery: deliveryError,
    payment: paymentError,
}

/** Por qué no se puede salir de `step`, o `null` si está completo. */
export const checkoutStepError = (step: CheckoutStepId, draft: CheckoutDraft): string | null => STEP_ERRORS[step](draft)

/** Lo que se paga ahora, en uno o varios medios. */
export const paidAmount = ({ payments, amount }: CheckoutPaymentData): number =>
    payments?.length ? payments.reduce((sum, p) => sum + (p.amount || 0), 0) : amount || 0

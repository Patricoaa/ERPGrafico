'use client'

import { useState } from 'react'
import { useContact } from '@/hooks/useContact'
import { useDteDraft } from '@/hooks/useDteDraft'
import { useServerDate } from '@/hooks/useServerDate'
import { manufacturingModeOf } from '@/lib/manufacturing-mode'
import { formatMoney } from '@/lib/money'
import { canEditManufacturing } from '../components/checkout/checkoutPayload'
import { checkoutStepError, paidAmount, type CheckoutDraft, type CheckoutStepId } from '../components/checkout/checkoutValidation'
import type { CheckoutDeliveryData, CheckoutDTEData, CheckoutPaymentData, SaleOrder, SaleOrderLine } from '../types'
import { useCreditApproval, type InitialCreditApproval } from './useCreditApproval'

interface SalesCheckoutStateOptions {
    order: SaleOrder | null
    total: number
    quickSale: boolean
    initial: {
        lines: SaleOrderLine[]
        step?: number
        customerId: string
        customerName: string
        dteData?: CheckoutDTEData
        paymentData?: CheckoutPaymentData
        deliveryData?: CheckoutDeliveryData
        approval: InitialCreditApproval
    }
}

const NEW_BOLETA: CheckoutDTEData = { type: 'BOLETA', number: '', date: '', attachment: null, isPending: false }
const NO_PAYMENT: CheckoutPaymentData = { method: null, amount: 0, treasuryAccountId: null, isPending: false }

function checkoutSteps(lines: SaleOrderLine[], order: SaleOrder | null): CheckoutStepId[] {
    // ADR-0204: el paso aparece con cualquier línea fabricable. Un pedido confirmado ya tiene sus OT:
    // la fabricación se edita ahí.
    const hasManufacturing = lines.some((line) => manufacturingModeOf(line) !== null) && canEditManufacturing(order)
    return ['customer', 'dte', ...(hasManufacturing ? ['manufacturing' as const] : []), 'delivery', 'payment']
}

/** El pago que cubría el total anterior sigue al nuevo; un abono, un pago dividido o un crédito total, no. */
function followTotal(payment: CheckoutPaymentData, previous: number, total: number): CheckoutPaymentData {
    const coveredTotal = payment.amount === previous || (payment.amount === 0 && !payment.method)
    return coveredTotal && !payment.payments?.length ? { ...payment, amount: total, tendered: undefined } : payment
}

/** Todo lo que el cajero va completando en el asistente de cobro, y cuándo puede avanzar. */
export function useSalesCheckoutState({ order, total, quickSale, initial }: SalesCheckoutStateOptions) {
    const { dateString } = useServerDate()
    const [lines, setLines] = useState(initial.lines)
    const steps = checkoutSteps(lines, order)
    // El carrito de un borrador pudo cambiar: el paso guardado puede ya no existir.
    const [step, setStep] = useState(
        quickSale && lines.length > 0 ? steps.length : Math.min(initial.step || 1, steps.length),
    )
    const [stepError, setStepError] = useState<string | null>(null)

    const [customerId, setCustomerId] = useState(initial.customerId)
    const { data: customer, refetch: refetchCustomer } = useContact(customerId ? Number(customerId) : null)
    // El nombre elegido se muestra mientras carga la ficha del cliente.
    const [pickedName, setPickedName] = useState(initial.customerName)

    const [dteData, setDteData] = useDteDraft(initial.dteData || NEW_BOLETA, dateString)
    const [isFolioValid, setIsFolioValid] = useState(true)
    const [isPeriodValid, setIsPeriodValid] = useState(true)
    const [deliveryData, setDeliveryData] = useState<CheckoutDeliveryData>(initial.deliveryData || { type: 'IMMEDIATE', date: null })
    const [paymentData, setPaymentData] = useState(initial.paymentData || NO_PAYMENT)
    const [paymentTotal, setPaymentTotal] = useState(total)
    if (total !== paymentTotal) {
        setPaymentTotal(total)
        setPaymentData(followTotal(paymentData, paymentTotal, total))
    }

    const approval = useCreditApproval(initial.approval)

    const stepId = steps[step - 1]

    /** `true` si el paso actual está completo; si no, deja a la vista lo que falta. */
    const checkStep = () => {
        const draft: CheckoutDraft = {
            lines, isSavedOrder: !!order, customerId, isDefaultCustomer: !!customer?.is_default_customer,
            dteData, isFolioValid, isPeriodValid, deliveryData, paymentData,
        }
        const error = checkoutStepError(stepId, draft)
        setStepError(error)
        return !error
    }

    /** `true` si lo que queda a crédito cabe en el cupo o está aprobado; si no, pide la aprobación. */
    const checkCredit = () => {
        if (approval.status === 'approved') return true
        if (approval.status === 'waiting') return false
        const available = Number(customer?.credit_available || 0)
        if (total - paidAmount(paymentData) > Math.max(0, available)) {
            approval.requireFor(`Crédito insuficiente (Disponible: ${formatMoney(available)}).`)
            return false
        }
        approval.reset()
        return true
    }

    return {
        lines, setLines,
        steps, step, stepId, totalSteps: steps.length,
        stepError, dismissStepError: () => setStepError(null),
        customer, customerId, setCustomerId, customerName: customer?.name ?? pickedName, setCustomerName: setPickedName, refetchCustomer,
        dteData, setDteData, setIsFolioValid, setIsPeriodValid,
        deliveryData, setDeliveryData,
        paymentData, setPaymentData,
        approval,
        next: () => { if (checkStep()) setStep(step + 1) },
        /** Vuelve un paso. Lo aprobado valía para la venta tal como estaba. */
        back: () => {
            approval.reset()
            setStepError(null)
            if (!quickSale) setStep(Math.max(1, step - 1))
        },
        isReadyToCharge: () => checkStep() && checkCredit(),
    }
}

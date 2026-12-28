"use client"

import { showApiError, getErrorMessage } from "@/lib/errors"
import { siiRegistrationError, type DteClass } from "@/lib/dte"
import { warnIfFiscalLinkFailed } from "@/lib/fiscal-link"
import { isUnconfirmedCharge } from "./chargeOutcome"
import { useState, useEffect, useMemo, useRef, forwardRef, useImperativeHandle, lazy, Suspense, useEffectEvent } from "react"
import { Button } from "@/components/ui/button"
import { Step1_Customer } from "./Step1_Customer"
import { Step2_DTE } from "./Step2_DTE"
import { Step2_Payment } from "./Step2_Payment"
import { useVatRate } from '@/hooks/useVatRate'
import { Step3_Delivery } from "./Step3_Delivery"
import { Step2_ManufacturingDetails } from "./Step2_ManufacturingDetails"
import { OrderSummaryCard } from "./OrderSummaryCard"
import { useGlobalModals } from "@/components/providers/GlobalModalProvider"
import { ProcessSummarySidebar } from "./ProcessSummarySidebar"
import { toast } from "sonner"
import { useContact, useContactCreditLedger } from "@/hooks/useContact"
import { useInvoices } from "@/features/billing"
import { getTask, useCanApprove } from "@/features/workflow"
import { formatMoney } from "@/lib/money"

import {Factory, ShieldAlert, CheckCircle2, FileWarning, Truck, User} from "lucide-react"
import { Banner, BaseModal, StepHeader } from '@/components/shared'

import { useServerDate } from "@/hooks/useServerDate"
import { generateUuidV4 } from "@/lib/uuid"

import {type SaleOrder, type SaleOrderLine, type CheckoutDTEData, type CheckoutPaymentData, type CheckoutDeliveryData, type CheckoutResponse} from "../../types"
import { canEditManufacturing, cleanManufacturingData, designFilesOf, existingOrderPayload } from "./checkoutPayload"
import type { Contact } from "@/features/contacts"
import { ManualTerminalNotice, paymentPartsPayload, type ManualTerminalReason } from "@/features/treasury"
import { lineFulfillmentMode, manufacturingModeOf } from "@/lib/manufacturing-mode"

// Carga bajo demanda: evita un import en ejecución contra el orden de features (ADR-0180).
const POSApprovalCard = lazy(() =>
    import("@/features/pos").then((m) => ({ default: m.POSApprovalCard })),
)

export interface CheckoutWizardState {
    step: number
    dteData: CheckoutDTEData
    paymentData: CheckoutPaymentData
    deliveryData: CheckoutDeliveryData
    isApproved: boolean
    isLoading: boolean
    selectedCustomerId: string | null
    selectedCustomerName: string
    isQuickSale: boolean
    isWaitingPayment: boolean
    phaseId?: 'customer' | 'dte' | 'manufacturing' | 'delivery' | 'payment'
}

export interface SalesCheckoutWizardViewProps {
    order: SaleOrder | null
    orderLines: SaleOrderLine[]
    total: number
    totalDiscountAmount?: number
    onComplete: (data?: CheckoutResponse) => void
    onCancel?: () => void
    /** Última comprobación antes de cobrar (el terminal se cobra antes de registrar la venta). `false` detiene el cierre. */
    onBeforeCharge?: () => Promise<boolean>
    /** Tras un cobro fallido: `true` si no llegó respuesta y no se sabe si la venta quedó registrada. */
    onChargeUnconfirmed?: (unconfirmed: boolean) => void
    onSuspend?: (finalState: CheckoutWizardState) => void
    customerName?: string
    initialCustomerName?: string
    initialCustomerId?: string
    channel?: string
    posSessionId?: number | null
    terminalId?: number
    terminalDeviceId?: number | null
    quickSale?: boolean
    initialStep?: number
    initialDteData?: CheckoutDTEData
    initialPaymentData?: CheckoutPaymentData
    initialDeliveryData?: CheckoutDeliveryData
    initialApprovalTaskId?: number | null
    initialIsWaitingApproval?: boolean
    initialIsApproved?: boolean
    initialDraftId?: number | null
    onStateChange?: (state: CheckoutWizardState) => void
    isInline?: boolean
    touchMode?: boolean
}

const UNCONFIRMED_TOAST_ID = "sale-unconfirmed"

export interface SalesCheckoutWizardViewHandle {
    goNext: () => Promise<void>
    goBack: () => void
    finishCheckout: () => Promise<void>
    step: number
    totalSteps: number
}

export const SalesCheckoutWizardView = forwardRef<SalesCheckoutWizardViewHandle, SalesCheckoutWizardViewProps>(function SalesCheckoutWizardView({
    order,
    orderLines: initialOrderLines,
    total,
    totalDiscountAmount = 0,
    onComplete,
    onCancel,
    onBeforeCharge,
    onChargeUnconfirmed,
    initialCustomerName = "",
    initialCustomerId = "",
    channel = "POS",
    posSessionId = null,
    terminalId,
    terminalDeviceId = null,
    quickSale = false,
    initialStep,
    initialDteData,
    initialPaymentData,
    initialDeliveryData,
    initialApprovalTaskId,
    initialIsWaitingApproval,
    initialIsApproved,
    initialDraftId,
    onStateChange,
    isInline = false,
    touchMode = false
}: SalesCheckoutWizardViewProps, ref) {
    const { dateString } = useServerDate()
    // Antes: "al cerrar el Hub". Ahora al cerrar la pila de fichas (pagos registrados en una OV)
    const { isSubModalActive: isHubOpen } = useGlobalModals()
    const { rate } = useVatRate()
    const { posCheckout, requestCredit } = useInvoices()

    const [currentOrderLines, setCurrentOrderLines] = useState<SaleOrderLine[]>(initialOrderLines)
    const [step, setStep] = useState(initialStep || 1)
    const [loading, setLoading] = useState(false)

    const idempotencyKeyRef = useRef<string>(generateUuidV4())

    // ADR-0204: the step shows with any manufacturable line; it is mandatory only for lines
    // that go to the workshop (lines delivered on the spot may add stages there).
    const hasManufacturing = useMemo(() => currentOrderLines.some((line: SaleOrderLine) =>
        manufacturingModeOf(line) !== null
    ), [currentOrderLines]);
    const hasWorkshop = useMemo(() => currentOrderLines.some((line: SaleOrderLine) =>
        lineFulfillmentMode(line) === 'WORKSHOP'
    ), [currentOrderLines]);

    const steps = useMemo(() => {
        const s: { id: string; label: string }[] = [
            { id: 'customer', label: 'Cliente' },
            { id: 'dte', label: 'Documento' },
        ]
        // A confirmed order already has its OTs: the configuration is edited there
        if (hasManufacturing && canEditManufacturing(order)) {
            s.push({ id: 'manufacturing', label: 'Fabricación' })
        }
        s.push({ id: 'delivery', label: 'Entrega' })
        s.push({ id: 'payment', label: 'Pago' })
        return s
    }, [hasManufacturing, order])

    const totalSteps = steps.length;

    const [selectedCustomerId, setSelectedCustomerId] = useState(initialCustomerId)
    const [selectedCustomerName, setSelectedCustomerName] = useState(initialCustomerName)
    const [selectedCustomer, setSelectedCustomer] = useState<Contact | null>(null)
    const [dteData, setDteData] = useState<CheckoutDTEData>(initialDteData || {
        type: 'BOLETA',
        number: '',
        date: dateString || '',
        attachment: null,
        isPending: false
    })
    const [paymentData, setPaymentData] = useState<CheckoutPaymentData>(initialPaymentData || {
        method: null,
        amount: 0,
        treasuryAccountId: null,
        isPending: false
    })
    const [deliveryData, setDeliveryData] = useState<CheckoutDeliveryData>(initialDeliveryData || {
        type: 'IMMEDIATE',
        date: null,
    })
    const [isFolioValid, setIsFolioValid] = useState(true)

    const [isPeriodValid, setIsPeriodValid] = useState(true)
    const [stepError, setStepError] = useState<string | null>(null)

    const { canApprove: canDirectApprove } = useCanApprove("CREDIT_POS_REQUEST")
    const didHydrateRef = useRef(false)

    // Sync order lines and hydrate step data
    useEffect(() => {
        if (!didHydrateRef.current) {
            didHydrateRef.current = true
            requestAnimationFrame(() => {
                setCurrentOrderLines(initialOrderLines)

                if (quickSale && currentOrderLines.length > 0) {
                    if (initialCustomerId) setSelectedCustomerId(initialCustomerId)
                    setStep(totalSteps)
                } else if (initialStep && initialStep > 1 && !quickSale) {
                    setStep(initialStep)
                } else {
                    setStep(initialStep ?? 1)
                }
            })
        }
    }, [initialStep, quickSale, totalSteps, currentOrderLines.length, initialCustomerId, initialOrderLines])

    useEffect(() => {
        if (dateString && !initialDteData) {
            requestAnimationFrame(() => {
                setDteData((prev: CheckoutDTEData) => ({ ...prev, date: dateString }))
            })
        }
    }, [dateString, initialDteData])

    const currentTotal = total

    const prevTotalRef = useRef(currentTotal)

    useEffect(() => {
        const hasTotalChanged = prevTotalRef.current !== currentTotal
        if (hasTotalChanged) {
            // amount 0 con método elegido es crédito total confirmado por el usuario: no se pisa.
            if (paymentData.amount === prevTotalRef.current || (paymentData.amount === 0 && !paymentData.method)) {
                setPaymentData((prev: CheckoutPaymentData) => ({ ...prev, amount: currentTotal, tendered: undefined }))
            }
            prevTotalRef.current = currentTotal
        }
    }, [currentTotal, paymentData.amount, paymentData.method])

    const [isWaitingApproval, setIsWaitingApproval] = useState(initialIsWaitingApproval || false)
    const [approvalTaskId, setApprovalTaskId] = useState<number | null>(initialApprovalTaskId || null)
    const [creditApprovalRequired, setCreditApprovalRequired] = useState(!!initialIsWaitingApproval || !!initialIsApproved)

    const [securityErrorMessage, setSecurityErrorMessage] = useState<string | null>(null)
    const [isApproved, setIsApproved] = useState(initialIsApproved || false)
    const [creditApprovalReason, setCreditApprovalReason] = useState<string | null>(null)
    const pollingIntervalRef = useRef<NodeJS.Timeout | null>(null)

    const [manualTerminalReason, setManualTerminalReason] = useState<ManualTerminalReason | null>(null)
    const [manualTerminalFailureReason, setManualTerminalFailureReason] = useState<string | null>(null)
    const [showInvoiceReminder, setShowInvoiceReminder] = useState(false)

    // Solo fetcheamos credit ledger si el cliente tiene saldo a usar.
    const creditLedgerEnabled = !!selectedCustomer && Number(selectedCustomer.credit_balance_used || 0) > 0
    const { refetch: refreshDebts } =
        useContactCreditLedger(creditLedgerEnabled ? selectedCustomer?.id ?? null : null)

    // Sync debts when Hub closes (after potential payments)
    const prevHubOpenRef = useRef(isHubOpen)
    useEffect(() => {
        if (prevHubOpenRef.current && !isHubOpen) {
            refreshDebts()
        }
        prevHubOpenRef.current = isHubOpen
    }, [isHubOpen, refreshDebts])

    const { data: customerDetails } = useContact(selectedCustomerId ? Number(selectedCustomerId) : null)

    useEffect(() => {
        if (customerDetails) {
            requestAnimationFrame(() => {
                setSelectedCustomer(customerDetails)
                setSelectedCustomerName(customerDetails.name)
            })
        } else if (!selectedCustomerId) {
            requestAnimationFrame(() => {
                setSelectedCustomer(null)
            })
        }
    }, [customerDetails, selectedCustomerId])

    useEffect(() => {
        if (onStateChange) {
            onStateChange({
                step,
                dteData,
                paymentData,
                deliveryData,
                isApproved,
                isLoading: loading,
                selectedCustomerId,
                selectedCustomerName,
                approvalTaskId,
                isWaitingApproval,
                isQuickSale: quickSale,
                isWaitingPayment: step === totalSteps,
                phaseId: steps[step - 1]?.id
            } as unknown as CheckoutWizardState)
        }
    }, [step, dteData, paymentData, deliveryData, approvalTaskId, isWaitingApproval, isApproved, loading, quickSale, onStateChange, selectedCustomerId, selectedCustomerName, totalSteps, steps])



    const renderStep = () => {
        const currentStepDef = steps[step - 1];
        if (!currentStepDef) return null;

        switch (currentStepDef.id) {
            case 'customer':
                return (
                    <div className="space-y-6">
                        <StepHeader title="Identificación del Cliente" description="Seleccione o cree el cliente para esta venta." icon={User} />
                        <Step1_Customer
                            selectedCustomerId={selectedCustomerId}
                            setSelectedCustomerId={(id) => setSelectedCustomerId(id || "")}
                            setSelectedCustomerName={setSelectedCustomerName}
                            touchMode={touchMode}
                            isInline={isInline}
                        />
                    </div>
                )
            case 'dte':
                return (
                    <div className="space-y-6">
                        <Step2_DTE
                            dteData={dteData}
                            setDteData={setDteData}
                            isDefaultCustomer={!!selectedCustomer?.is_default_customer}
                            onValidityChange={(isValid) => setIsFolioValid(isValid)}
                            onPeriodValidityChange={(isValid) => setIsPeriodValid(isValid)}
                            touchMode={touchMode}
                            customerRut={selectedCustomer?.tax_id}
                            total={currentTotal}
                        />
                    </div>
                )
            case 'manufacturing':
                return (
                    <div className="space-y-6">
                        <StepHeader title="Configuración de la Fabricación" description="Especifique los parámetros técnicos para la producción." icon={Factory} />
                        <Step2_ManufacturingDetails
                            orderLines={currentOrderLines}
                            setOrderLines={setCurrentOrderLines}
                            customer={selectedCustomerName ? { name: selectedCustomerName, tax_id: selectedCustomer?.tax_id ?? null } : null}
                        />
                    </div>
                )
            case 'delivery':
                return (
                    <div className="space-y-6">
                        <StepHeader title="Logística y Entrega" description="Defina cómo y cuándo se entregarán los productos." icon={Truck} />
                        <Step3_Delivery deliveryData={deliveryData} setDeliveryData={setDeliveryData} orderLines={currentOrderLines} />
                    </div>
                )
            case 'payment':
                return (
                    <Step2_Payment paymentData={paymentData} setPaymentData={setPaymentData} total={currentTotal} terminalId={terminalId} customerCreditBalance={Number((selectedCustomer as unknown as Record<string, unknown>)?.credit_balance || 0)} />
                )
            default:
                return null;
        }
    }

    const validateCurrentStep = async (): Promise<{ isValid: boolean, requireApproval?: boolean }> => {
        try {
            setCreditApprovalRequired(false)
            setStepError(null)
            const currentStepDef = steps[step - 1];
            if (!currentStepDef) return { isValid: false };

            switch (currentStepDef.id) {
                case 'customer':
                    if (!selectedCustomerId) {
                        setStepError("Debe seleccionar un cliente para continuar.")
                        return { isValid: false }
                    }
                    if (hasWorkshop && selectedCustomer?.is_default_customer) {
                        setStepError("No se puede utilizar el cliente por defecto para productos que van al taller.")
                        return { isValid: false }
                    }
                    return { isValid: true }

                case 'dte':
                    const siiError = siiRegistrationError(
                        { dteClass: dteData.type as DteClass, isPending: dteData.isPending, pickedFiscalMatchId: dteData.pickedFiscalMatchId },
                        "sale",
                        isPeriodValid,
                    )
                    if (siiError) {
                        setStepError(siiError)
                        return { isValid: false }
                    }
                    if (dteData.pickedFiscalMatchId) {
                        return { isValid: true }
                    }

                    // Tax Period Validation (Handled visually in live, but enforced here)
                    if (!dteData.isPending && dteData.date) {
                        if (!isPeriodValid) {
                            setStepError("No se puede continuar. El periodo ya se encuentra cerrado.")
                            return { isValid: false }
                        }
                    }
                    return { isValid: true }

                case 'manufacturing':
                    const pendingItems = currentOrderLines.filter((line: SaleOrderLine) =>
                        lineFulfillmentMode(line) === 'WORKSHOP' && !line.manufacturing_data
                    )
                    if (pendingItems.length > 0) {
                        setStepError(`Tiene ${pendingItems.length} productos sin configurar detalles de fabricación.`)
                        return { isValid: false }
                    }
                    // Adding stages here may send a line to the workshop after the customer step.
                    if (hasWorkshop && selectedCustomer?.is_default_customer) {
                        setStepError("Hay productos que van al taller: vuelva al paso Cliente y elija un cliente distinto del cliente por defecto.")
                        return { isValid: false }
                    }
                    return { isValid: true }

                case 'delivery': {
                    const isOnlyService = currentOrderLines.every(line => line.product_type === 'SERVICE')
                    if (isOnlyService && !deliveryData.date) {
                        setStepError("Debe seleccionar una fecha de cumplimiento para continuar.")
                        return { isValid: false }
                    }
                    if ((deliveryData.type === 'SCHEDULED' || deliveryData.type === 'PARTIAL') && !deliveryData.date) {
                        setStepError("Debe seleccionar una fecha de entrega para continuar.")
                        return { isValid: false }
                    }
                    if (deliveryData.type === 'PARTIAL') {
                        const hasPartialQty = (deliveryData.partialQuantities || []).some(pq => pq.dispatchedQty > 0)
                        if (!hasPartialQty) {
                            setStepError("Debe especificar al menos una cantidad a despachar inmediatamente.")
                            return { isValid: false }
                        }
                    }
                    return { isValid: true }
                }

                case 'payment': {
                    const multiPayments = paymentData.payments
                    const hasMultiPayment = Array.isArray(multiPayments) && multiPayments.length > 0

                    if (hasMultiPayment) {
                        if (multiPayments.length < 2) {
                            setStepError("Seleccione al menos 2 formas de pago o use un único método.")
                            return { isValid: false }
                        }
                        const totalPaid = multiPayments.reduce((s: number, p: { amount: number }) => s + (p.amount || 0), 0)

                        for (const [i, p] of multiPayments.entries()) {
                            if (!p.method) {
                                setStepError(`Pago #${i + 1}: método no especificado.`)
                                return { isValid: false }
                            }
                            if (p.method !== 'CREDIT' && p.method !== 'CREDIT_BALANCE') {
                                if (!p.treasuryAccountId && !p.checkNumber) {
                                    setStepError(`Pago #${i + 1}: debe seleccionar una cuenta de destino.`)
                                    return { isValid: false }
                                }
                            }
                            if (p.method === 'CHECK' && p.amount > 0 && !p.checkNumber) {
                                setStepError(`Pago #${i + 1}: debe ingresar el N° de Cheque.`)
                                return { isValid: false }
                            }
                            if (p.method === 'CHECK' && p.amount > 0 && !p.checkBankId) {
                                setStepError(`Pago #${i + 1}: debe seleccionar el banco emisor.`)
                                return { isValid: false }
                            }
                        }

                        if (!approvalTaskId && !isApproved) {
                            if (totalPaid < currentTotal) {
                                const requiredCredit = currentTotal - totalPaid;
                                const creditAvailable = Number(selectedCustomer?.credit_available || 0);
                                if (requiredCredit > creditAvailable) {
                                    setCreditApprovalReason(`Crédito insuficiente (Disponible: ${formatMoney(creditAvailable)}).`);
                                    setCreditApprovalRequired(true);
                                    return { isValid: false, requireApproval: true };
                                }
                            }
                        }
                    } else {
                        if (!paymentData.method) {
                            setStepError("Debe seleccionar un método de pago.")
                            return { isValid: false }
                        }
                        if (paymentData.method !== 'CREDIT' && paymentData.method !== 'CREDIT_BALANCE' && paymentData.amount > 0) {
                            if (!paymentData.treasuryAccountId) {
                                setStepError("Debe seleccionar una cuenta de destino.")
                                return { isValid: false }
                            }
                        }
                        if (paymentData.method === 'CHECK' && paymentData.amount > 0 && !paymentData.checkNumber) {
                            setStepError("Debe ingresar el N° de Cheque para registrar el pago.")
                            return { isValid: false }
                        }
                        if (paymentData.method === 'CHECK' && paymentData.amount > 0 && !paymentData.checkBankId) {
                            setStepError("Debe seleccionar el banco emisor del cheque.")
                            return { isValid: false }
                        }
                        if (!approvalTaskId && !isApproved) {
                            const amountPaid = paymentData.amount || 0;
                            if (amountPaid < currentTotal) {
                                const requiredCredit = currentTotal - amountPaid;
                                const creditAvailable = Number(selectedCustomer?.credit_available || 0);
                                if (requiredCredit > creditAvailable) {
                                    setCreditApprovalReason(`Crédito insuficiente (Disponible: ${formatMoney(creditAvailable)}).`);
                                    setCreditApprovalRequired(true);
                                    return { isValid: false, requireApproval: true };
                                }
                            }
                        }
                    }
                    return { isValid: true }
                }

                default:
                    return { isValid: true }
            }
        } catch (error) {
            showApiError(error, "Ocurrió un error inesperado al validar la venta.")
            return { isValid: false }
        }
    }

    const handleNext = async () => {
        const validation = await validateCurrentStep()
        if (!validation.isValid) return

        const currentStepDef = steps[step - 1];
        if (currentStepDef.id === 'dte' && !isFolioValid && !dteData.isPending) {
            setStepError("El número de folio ya ha sido utilizado. Ingrese uno válido para continuar.")
            return
        }

        setStepError(null)
        setStep(prev => prev + 1)
    }

    const handleBack = () => {
        if (pollingIntervalRef.current) clearInterval(pollingIntervalRef.current)
        setIsWaitingApproval(false)
        setApprovalTaskId(null)
        setCreditApprovalRequired(false)
        setStepError(null)
        if ((step === 1 || quickSale) && onCancel) {
            onCancel()
        } else {
            setStep(prev => Math.max(1, prev - 1))
        }
    }

    const serializeLine = (l: SaleOrderLine) => {
        return {
            product: l.product || l.id || null,
            description: l.product_name || l.description,
            quantity: l.qty || l.quantity || 0,
            unit_price: l.unit_price_net || l.unit_price,
            unit_price_gross: l.unit_price_gross,
            uom: l.uom || null,
            tax_rate: (dteData.type === 'FACTURA_EXENTA' || dteData.type === 'BOLETA_EXENTA') ? 0 : rate,
            discount_amount: l.discount_amount || 0,
            discount_percentage: parseFloat(((l.discount_percentage || 0)).toFixed(2)),
            manufacturing_data: cleanManufacturingData(l),
        }
    }

    // Checkout handlers
    const executeCheckout = async () => {
        setLoading(true)
        toast.dismiss(UNCONFIRMED_TOAST_ID)
        const idempotencyKey = idempotencyKeyRef.current
        try {
            const formData = new FormData()

            const payloadOrder = order ? existingOrderPayload(order, currentOrderLines) : {
                customer: selectedCustomerId ? parseInt(selectedCustomerId) : null,
                payment_method: paymentData.method,
                payment_method_id: paymentData.paymentMethodId ?? null,
                channel: channel,
                total_discount_amount: totalDiscountAmount,
                notes: deliveryData.notes ?? "",
                lines: currentOrderLines.map(serializeLine)
            }
            formData.append('order_data', JSON.stringify(payloadOrder))

            currentOrderLines.forEach((l: SaleOrderLine, lineIdx: number) => {
                designFilesOf(l).forEach((file: File, fileIdx: number) => {
                    formData.append(`line_${lineIdx}_design_${fileIdx}`, file)
                })
            })

            formData.append('dte_type', dteData.type)
            formData.append('is_pending_registration', dteData.isPending.toString())
            if (dteData.number) formData.append('document_number', dteData.number)
            if (dteData.date) formData.append('document_date', dteData.date)
            if (dteData.attachment) formData.append('document_attachment', dteData.attachment)
            if (dteData.pickedFiscalMatchId) formData.append('fiscal_match_id', dteData.pickedFiscalMatchId.toString())
            const multiPayments = paymentData.payments
            const hasMultiPayment = Array.isArray(multiPayments) && multiPayments.length > 0

            if (hasMultiPayment) {
                formData.append('payments', JSON.stringify(paymentPartsPayload(multiPayments)))
                const totalPaid = multiPayments.reduce((s: number, p: { amount: number }) => s + (p.amount || 0), 0)
                formData.append('payment_method', multiPayments[0].method || 'NOT_SET')
                formData.append('amount', totalPaid.toString())
            } else {
                const finalPaymentMethod = paymentData.amount === 0 ? 'CREDIT' : (paymentData.method || "NOT_SET")
                formData.append('payment_method', finalPaymentMethod)
                if (paymentData.paymentMethodId && paymentData.amount > 0) {
                    formData.append('payment_method_id', paymentData.paymentMethodId.toString())
                }
                formData.append('amount', paymentData.amount.toString())
                if (paymentData.treasuryAccountId && paymentData.amount > 0) formData.append('treasury_account_id', paymentData.treasuryAccountId.toString())
                if (paymentData.method === 'CHECK' && paymentData.checkNumber) formData.append('check_number', paymentData.checkNumber)
                if (paymentData.method === 'CHECK' && paymentData.checkBankId) formData.append('check_bank_id', paymentData.checkBankId.toString())
                if (paymentData.method === 'CHECK' && paymentData.checkDueDate) formData.append('check_due_date', paymentData.checkDueDate)
            }
            formData.append('payment_is_pending', paymentData.isPending.toString())
            formData.append('payment_type', 'INBOUND')

            formData.append('delivery_type', deliveryData.type)
            if (deliveryData.date) formData.append('delivery_date', deliveryData.date)
            if (deliveryData.type === 'PARTIAL' && deliveryData.partialQuantities) {
                formData.append('immediate_lines', JSON.stringify(deliveryData.partialQuantities.map(pq => ({
                    line_id: pq.lineId,
                    product_id: pq.productId,
                    quantity: pq.dispatchedQty,
                    uom: pq.uom
                }))))
            }

            if (posSessionId) {
                formData.append('pos_session_id', posSessionId.toString())
            }

            if (approvalTaskId) {
                formData.append('credit_approval_task_id', approvalTaskId.toString())
            }

            if (isApproved && !approvalTaskId) {
                formData.append('direct_credit_approval', 'true')
            }

            if (initialDraftId) {
                formData.append('draft_id', initialDraftId.toString())
            }

            let retries = 0
            const MAX_RETRIES = 5
            while (true) {
                try {
                    const response = await posCheckout({ payload: formData, idempotencyKey }) as CheckoutResponse
                    idempotencyKeyRef.current = generateUuidV4()
                    toast.success("Venta procesada correctamente")
                    warnIfFiscalLinkFailed(response)
                    onComplete(response)
                    return
                } catch (retryError: unknown) {
                    const is425 = (retryError as { response?: { status?: number } })?.response?.status === 425
                    if (is425 && retries < MAX_RETRIES) {
                        retries++
                        await new Promise(resolve => setTimeout(resolve, 2000))
                        continue
                    }
                    throw retryError
                }
            }
        } catch (error: unknown) {
            // The server answered (e.g. 400): its record now belongs to that request, so a
            // corrected retry needs a new key or it gets 409 "reused with a different request".
            // Keep the key when the app gave no answer and the sale may be recorded, so the retry
            // stays idempotent.
            const unconfirmed = isUnconfirmedCharge(error)
            onChargeUnconfirmed?.(unconfirmed)
            if (!unconfirmed) {
                idempotencyKeyRef.current = generateUuidV4()
            }
            console.error("Checkout error:", error)
            // Sin respuesta del servidor no sabemos si la venta quedó registrada (P2-16).
            const rawError = unconfirmed
                ? "No sabemos si la venta quedó registrada: se cortó la conexión. Puede reintentar, no se duplicará; si prefiere, revise antes en Ventas."
                : getErrorMessage(error) || "Error al procesar la venta"
            const errorMessage = String(rawError)

            if (errorMessage.includes("Intento de aumento de crédito") ||
                errorMessage.includes("Aprobación de crédito fue emitida para otro cliente") ||
                errorMessage.includes("Seguridad:")) {
                setSecurityErrorMessage(errorMessage)
            } else if (unconfirmed) {
                // Se queda hasta que el cajero la cierre o reintente: no puede pasar inadvertida.
                toast.error(errorMessage, { id: UNCONFIRMED_TOAST_ID, duration: Infinity, closeButton: true })
            } else {
                toast.error(errorMessage)
            }

            if (approvalTaskId && !errorMessage.includes("Intento de aumento") && !errorMessage.includes("Seguridad:")) {
                setApprovalTaskId(null)
                setIsWaitingApproval(false)
            }
        } finally {
            setLoading(false)
        }
    }

    const isTerminalIntegrationPayment = paymentData.isTerminalIntegration === true

    const handleFinish = async () => {
        const validation = await validateCurrentStep()
        if (validation.requireApproval) return
        if (!validation.isValid) return

        if (onBeforeCharge) {
            setLoading(true)
            const canCharge = await onBeforeCharge().finally(() => setLoading(false))
            if (!canCharge) return
        }

        if (isTerminalIntegrationPayment && dteData.type === 'BOLETA') {
            setManualTerminalReason('BOLETA_MANUAL')
            return
        }

        if (isTerminalIntegrationPayment && dteData.type !== 'BOLETA') {
            setManualTerminalReason('FACTURA_CARD')
            return
        }

        if (terminalDeviceId && !isTerminalIntegrationPayment && dteData.type === 'BOLETA') {
            // Boleta + pago no-tarjeta en caja con terminal → confirmar cobro manual
            setManualTerminalReason('BOLETA_MANUAL')
            return
        }

        if (terminalDeviceId && !isTerminalIntegrationPayment && dteData.type !== 'BOLETA' && dteData.isPending) {
            setShowInvoiceReminder(true)
            return
        }

        // Flujo directo: sin terminal o factura sin tarjeta
        executeCheckout()
    }

    const handleManualTerminalConfirm = () => {
        setManualTerminalReason(null)
        setManualTerminalFailureReason(null)
        executeCheckout()
    }

    const handleManualTerminalCancel = () => {
        setManualTerminalReason(null)
        setManualTerminalFailureReason(null)
    }

    const handleSwitchPaymentMethod = () => {
        setManualTerminalReason(null)
        setManualTerminalFailureReason(null)
        setPaymentData((prev: CheckoutPaymentData) => ({
            ...prev,
            method: null,
            paymentMethodId: undefined,
            treasuryAccountId: null,
            isTerminalIntegration: false,
        }))
        setStep(totalSteps)
    }

    const handleRequestApproval = async () => {
        setIsWaitingApproval(true)
        try {
            // Re-using logic to build formData
            // This would normally be abstracted into a helper
            const payloadOrder = order ? existingOrderPayload(order, currentOrderLines) : {
                customer: selectedCustomerId ? parseInt(selectedCustomerId) : null,
                payment_method: paymentData.method,
                payment_method_id: paymentData.paymentMethodId ?? null,
                channel: channel,
                total_discount_amount: totalDiscountAmount,
                notes: deliveryData.notes ?? "",
                // Same lines as the checkout: the approved sale must keep its manufacturing data
                lines: currentOrderLines.map(serializeLine)
            }
            const formData = new FormData()
            formData.append('order_data', JSON.stringify(payloadOrder))
            formData.append('dte_type', dteData.type)
            formData.append('payment_method', paymentData.method || "NOT_SET")
            formData.append('amount', paymentData.amount.toString())
            if (posSessionId) formData.append('pos_session_id', posSessionId.toString())
            if (initialDraftId) formData.append('draft_id', initialDraftId.toString())

            const response = await requestCredit(formData) as { task_id: number }
            const taskId = response.task_id
            setApprovalTaskId(taskId)
            pollApprovalStatus(taskId)
        } catch (error: unknown) {
            console.error("Error requesting approval:", error)
            showApiError(error, "Error al solicitar aprobación")
            setIsWaitingApproval(false)
        }
    }

    const checkApprovalStatus = async (taskId: number, silent = false) => {
        try {
            const task = await getTask<{ status: string, data: unknown, rejection_reason?: string }>(taskId)

            if (task.status === 'COMPLETED') {
                if (pollingIntervalRef.current) clearInterval(pollingIntervalRef.current)
                if (!silent) toast.success("¡Crédito aprobado!") // only explicitly toast if manual check
                setIsWaitingApproval(false)
                setIsApproved(true)
                return 'COMPLETED'
            } else if (task.status === 'REJECTED' || task.status === 'CANCELLED') {
                if (pollingIntervalRef.current) clearInterval(pollingIntervalRef.current)
                toast.error("La solicitud de crédito fue rechazada.")
                setIsWaitingApproval(false)
                setApprovalTaskId(null)
                return 'REJECTED'
            } else {
                if (!silent) toast.info("Aún está pendiente de autorización...")
                return 'PENDING'
            }
        } catch (error) {
            if (!silent) showApiError(error, "Error al consultar la tarea.")
            return 'ERROR'
        }
    }

    const pollApprovalStatus = (taskId: number) => {
        if (pollingIntervalRef.current) clearInterval(pollingIntervalRef.current)

        // Run immediately first
        checkApprovalStatus(taskId, true)

        pollingIntervalRef.current = setInterval(() => {
            checkApprovalStatus(taskId, true)
        }, 5000)
    }

    const resumePolling = useEffectEvent((taskId: number) => pollApprovalStatus(taskId))

    // Auto-resume polling if loaded from draft in waiting state
    useEffect(() => {
        if (isWaitingApproval && approvalTaskId && !pollingIntervalRef.current) {
            resumePolling(approvalTaskId)
        }
    }, [isWaitingApproval, approvalTaskId])

    const cancelApprovalRequest = () => {
        if (pollingIntervalRef.current) clearInterval(pollingIntervalRef.current)
        setIsWaitingApproval(false)
        setApprovalTaskId(null)
        setCreditApprovalRequired(false)
    }

    const handleDirectApproval = () => {
        setIsApproved(true)
        setCreditApprovalRequired(false)
        setCreditApprovalReason(null)
        toast.success("Venta aprobada directamente")
    }

    useEffect(() => {
        return () => { if (pollingIntervalRef.current) clearInterval(pollingIntervalRef.current) }
    }, [])

    useImperativeHandle(ref, () => ({
        goNext: handleNext,
        goBack: handleBack,
        finishCheckout: handleFinish,
        step,
        totalSteps,
    }))

    return (
        <div className={`flex h-full min-h-0 ${isInline ? 'flex-col' : ''}`}>
            {!isInline && (
                <ProcessSummarySidebar
                    currentStep={step}
                    totalSteps={totalSteps}
                    customerName={selectedCustomerName}
                    hasManufacturing={hasManufacturing}
                    dteType={step > 1 ? dteData.type : undefined}
                    paymentData={step === totalSteps ? {
                        method: (paymentData.method || "NOT_SET") as string,
                        amount: paymentData.amount,
                        creditAssigned: paymentData.amount < currentTotal ? currentTotal - paymentData.amount : 0
                    } : undefined}
                    deliveryData={steps.findIndex(s => s.id === 'delivery') !== -1 && step > (steps.findIndex(s => s.id === 'delivery') + 1) ? {
                        ...deliveryData,
                        date: deliveryData.date || undefined
                    } : undefined}
                />
            )}

            <div className="flex-1 flex flex-col min-h-0">
                <div className="flex-1 min-h-0 overflow-y-auto p-6">
                    <>
                        {/* Pending Debts Banner rendered inside Step2_DTE */}

                        {creditApprovalRequired && (
                            <Suspense fallback={null}>
                                <POSApprovalCard
                                    state={isApproved ? 'approved' : isWaitingApproval ? 'waiting' : 'required'}
                                    reason={creditApprovalReason}
                                    canDirectApprove={canDirectApprove}
                                    approvalTaskId={approvalTaskId}
                                    onAdjust={cancelApprovalRequest}
                                    onDirectApprove={handleDirectApproval}
                                    onRequest={handleRequestApproval}
                                    onCancel={cancelApprovalRequest}
                                    onVerify={(taskId) => checkApprovalStatus(taskId, false)}
                                />
                            </Suspense>
                        )}

                        {securityErrorMessage && (
                            <Banner
                                tone="destructive"
                                icon={ShieldAlert}
                                title="Alerta de seguridad"
                                bleed="lg"
                                className="mb-4"
                                actions={
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => {
                                            setSecurityErrorMessage(null)
                                            setApprovalTaskId(null)
                                            setIsApproved(false)
                                            setIsWaitingApproval(false)
                                            setCreditApprovalRequired(false)
                                        }}
                                        className="h-control-sm shrink-0 uppercase font-medium text-3xs"
                                    >
                                        Entendido
                                    </Button>
                                }
                            >
                                {securityErrorMessage}
                            </Banner>
                        )}

                        {stepError && (
                            <Banner
                                tone="destructive"
                                icon={FileWarning}
                                title="Verificación requerida"
                                bleed="lg"
                                className="mb-4"
                                onDismiss={() => setStepError(null)}
                            >
                                {stepError}
                            </Banner>
                        )}

                        <div className={((creditApprovalRequired || isWaitingApproval) && !isApproved) || securityErrorMessage ? "opacity-30 pointer-events-none" : ""}>
                            {renderStep()}
                        </div>
                    </>
                </div>
            </div>

            {!isInline && (
                <div className="w-80 border-l hidden lg:block overflow-y-auto">
                    <OrderSummaryCard
                        orderLines={currentOrderLines}
                        total={currentTotal}
                        totalDiscountAmount={totalDiscountAmount}
                        dteType={dteData.type}
                        customer={selectedCustomer || undefined}
                        paymentMethod={paymentData.method}
                        paymentAmount={paymentData.amount}
                    />
                </div>
            )}

            <BaseModal
                open={!!manualTerminalReason}
                onOpenChange={handleManualTerminalCancel}
                title="Aviso de Registro Manual"
                size="sm"
            >
                {manualTerminalReason && (
                    <ManualTerminalNotice
                        reason={manualTerminalReason}
                        amount={paymentData.amount > 0 ? paymentData.amount : currentTotal}
                        totalAmount={currentTotal}
                        tenderedAmount={paymentData.tendered}
                        paymentMethodName={paymentData.method ?? undefined}
                        failureReason={manualTerminalFailureReason ?? undefined}
                        onConfirm={handleManualTerminalConfirm}
                        onCancel={handleManualTerminalCancel}
                        onSwitchPaymentMethod={handleSwitchPaymentMethod}
                        isLoading={loading}
                        requiresInvoiceReminder={dteData.isPending}
                    />
                )}
            </BaseModal>

            <BaseModal
                open={showInvoiceReminder}
                onOpenChange={(open) => {
                    if (!open) {
                        setShowInvoiceReminder(false)
                    }
                }}
                title="Atención: Factura Pendiente"
                size="sm"
            >
                <div className="flex flex-col items-center gap-6 py-4">
                    <div className="flex h-16 w-16 items-center justify-center rounded-md border border-destructive/30 bg-destructive/10">
                        <FileWarning className="h-8 w-8 text-destructive" />
                    </div>
                    <div className="text-center space-y-2">
                        <h4 className=" text-lg font-black uppercase tracking-tight text-foreground">
                            Emitir Factura
                        </h4>
                        <p className="text-sm text-muted-foreground leading-relaxed">
                            Al finalizar el cobro, ten presente que marcaste que la Factura será emitida posteriormente. Emite la factura externamente (SII Gratuito) e ingresa los folios al sistema.                            
                        </p>
                    </div>
                    <div className="w-full pt-4">
                        <Button
                            variant="default"
                            className="w-full h-control-touch font-black uppercase tracking-widest text-xs rounded-sm "
                            onClick={() => {
                                setShowInvoiceReminder(false)
                                executeCheckout()
                            }}
                        >
                            <CheckCircle2 className="mr-2 h-4 w-4" />
                            Entendido, Ir a Pagar
                        </Button>
                    </div>
                </div>
            </BaseModal>

        </div>
    )
})

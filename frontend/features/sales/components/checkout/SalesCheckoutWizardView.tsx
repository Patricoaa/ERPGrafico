"use client"

import { getErrorMessage } from "@/lib/errors"
import { warnIfFiscalLinkFailed } from "@/lib/fiscal-link"
import { isUnconfirmedCharge } from "./chargeOutcome"
import { useState, useEffect, useRef, forwardRef, useImperativeHandle, lazy, Suspense } from "react"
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
import { useInvoices } from "@/features/billing"
import { useCanApprove } from "@/features/workflow"

import {Factory, ShieldAlert, CheckCircle2, FileWarning, Truck, User} from "lucide-react"
import { Banner, BaseModal, StepHeader } from '@/components/shared'

import { generateUuidV4 } from "@/lib/uuid"

import {type SaleOrder, type SaleOrderLine, type CheckoutDTEData, type CheckoutPaymentData, type CheckoutDeliveryData, type CheckoutResponse} from "../../types"
import { useSalesCheckoutState } from "../../hooks/useSalesCheckoutState"
import { checkoutFormData, creditRequestFormData, type CheckoutSale } from "./checkoutPayload"
import type { CheckoutStepId } from "./checkoutValidation"
import { ManualTerminalNotice } from "@/features/treasury"
import { manufacturingModeOf } from "@/lib/manufacturing-mode"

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
    phaseId?: CheckoutStepId
    approvalTaskId: number | null
    isWaitingApproval: boolean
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

/** Aviso que el cajero confirma antes de registrar la venta. */
type ChargeNotice = "BOLETA_MANUAL" | "FACTURA_CARD" | "INVOICE_REMINDER"

function chargeNotice(dteData: CheckoutDTEData, paymentData: CheckoutPaymentData, hasTerminal: boolean): ChargeNotice | null {
    const isBoleta = dteData.type === "BOLETA"
    if (paymentData.isTerminalIntegration) return isBoleta ? "BOLETA_MANUAL" : "FACTURA_CARD"
    if (!hasTerminal) return null
    if (isBoleta) return "BOLETA_MANUAL"
    return dteData.isPending ? "INVOICE_REMINDER" : null
}

export interface SalesCheckoutWizardViewHandle {
    goNext: () => Promise<void>
    goBack: () => void
    finishCheckout: () => Promise<void>
    step: number
    totalSteps: number
}

export const SalesCheckoutWizardView = forwardRef<SalesCheckoutWizardViewHandle, SalesCheckoutWizardViewProps>(function SalesCheckoutWizardView({
    order,
    orderLines,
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
    // Pila de fichas abiertas encima: en ellas se pueden registrar pagos de una OV.
    const { isSubModalActive } = useGlobalModals()
    const { rate } = useVatRate()
    const { posCheckout } = useInvoices()
    const { canApprove: canDirectApprove } = useCanApprove("CREDIT_POS_REQUEST")

    const checkout = useSalesCheckoutState({
        order, total, quickSale,
        initial: {
            lines: orderLines, step: initialStep, customerId: initialCustomerId, customerName: initialCustomerName,
            dteData: initialDteData, paymentData: initialPaymentData, deliveryData: initialDeliveryData,
            approval: { taskId: initialApprovalTaskId, isWaiting: initialIsWaitingApproval, isApproved: initialIsApproved },
        },
    })
    const {
        lines, step, stepId, totalSteps, customer, customerId, customerName, refetchCustomer,
        dteData, setDteData, deliveryData, setDeliveryData, paymentData, setPaymentData, approval,
    } = checkout
    const isApproved = approval.status === 'approved'
    const isWaitingApproval = approval.status === 'waiting'

    const [loading, setLoading] = useState(false)
    const [notice, setNotice] = useState<ChargeNotice | null>(null)
    const [securityErrorMessage, setSecurityErrorMessage] = useState<string | null>(null)
    const idempotencyKeyRef = useRef<string>(generateUuidV4())

    // Al cerrar una ficha pudo registrarse un pago: el cupo del cliente cambia.
    const wasSubModalActive = useRef(isSubModalActive)
    useEffect(() => {
        if (wasSubModalActive.current && !isSubModalActive && customerId) {
            void refetchCustomer()
        }
        wasSubModalActive.current = isSubModalActive
    }, [isSubModalActive, customerId, refetchCustomer])

    useEffect(() => {
        onStateChange?.({
            step,
            dteData,
            paymentData,
            deliveryData,
            isApproved,
            isLoading: loading,
            selectedCustomerId: customerId,
            selectedCustomerName: customerName,
            approvalTaskId: approval.taskId,
            isWaitingApproval,
            isQuickSale: quickSale,
            isWaitingPayment: step === totalSteps,
            phaseId: stepId
        })
    }, [step, dteData, paymentData, deliveryData, approval.taskId, isWaitingApproval, isApproved, loading, quickSale, onStateChange, customerId, customerName, totalSteps, stepId])

    const renderStep = () => {
        switch (stepId) {
            case 'customer':
                return (
                    <div className="space-y-6">
                        <StepHeader title="Identificación del Cliente" description="Seleccione o cree el cliente para esta venta." icon={User} />
                        <Step1_Customer
                            selectedCustomerId={customerId}
                            setSelectedCustomerId={(id) => checkout.setCustomerId(id || "")}
                            setSelectedCustomerName={checkout.setCustomerName}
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
                            isDefaultCustomer={!!customer?.is_default_customer}
                            onValidityChange={checkout.setIsFolioValid}
                            onPeriodValidityChange={checkout.setIsPeriodValid}
                            touchMode={touchMode}
                            customerRut={customer?.tax_id}
                            total={total}
                        />
                    </div>
                )
            case 'manufacturing':
                return (
                    <div className="space-y-6">
                        <StepHeader title="Configuración de la Fabricación" description="Especifique los parámetros técnicos para la producción." icon={Factory} />
                        <Step2_ManufacturingDetails
                            orderLines={lines}
                            setOrderLines={checkout.setLines}
                            customer={customerName ? { name: customerName, tax_id: customer?.tax_id ?? null } : null}
                        />
                    </div>
                )
            case 'delivery':
                return (
                    <div className="space-y-6">
                        <StepHeader title="Logística y Entrega" description="Defina cómo y cuándo se entregarán los productos." icon={Truck} />
                        <Step3_Delivery deliveryData={deliveryData} setDeliveryData={setDeliveryData} orderLines={lines} />
                    </div>
                )
            case 'payment':
                return (
                    <Step2_Payment paymentData={paymentData} setPaymentData={setPaymentData} total={total} terminalId={terminalId} customerCreditBalance={Number((customer as unknown as Record<string, unknown>)?.credit_balance || 0)} />
                )
        }
    }

    const handleNext = async () => checkout.next()

    const handleBack = () => {
        checkout.back()
        if (step === 1 || quickSale) onCancel?.()
    }

    const sale: CheckoutSale = {
        order, lines, customerId, channel, totalDiscountAmount, vatRate: rate,
        dteData, paymentData, deliveryData, posSessionId, draftId: initialDraftId,
    }

    // Checkout handlers
    const executeCheckout = async () => {
        setLoading(true)
        toast.dismiss(UNCONFIRMED_TOAST_ID)
        const idempotencyKey = idempotencyKeyRef.current
        try {
            const formData = checkoutFormData(sale, approval)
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

            // Un fallo ajeno (stock, conexión) no gasta la aprobación: el reintento lleva la misma.
            // Las alertas de seguridad la olvidan al cerrar su aviso.
            if (approval.taskId && errorMessage.includes("aprobación de crédito") && !errorMessage.includes("Seguridad:")) {
                approval.reset()
            }
        } finally {
            setLoading(false)
        }
    }

    const handleFinish = async () => {
        if (!checkout.isReadyToCharge()) return

        if (onBeforeCharge) {
            setLoading(true)
            const canCharge = await onBeforeCharge().finally(() => setLoading(false))
            if (!canCharge) return
        }

        const pendingNotice = chargeNotice(dteData, paymentData, !!terminalDeviceId)
        if (pendingNotice) {
            setNotice(pendingNotice)
            return
        }
        void executeCheckout()
    }

    const confirmNotice = () => {
        setNotice(null)
        void executeCheckout()
    }

    const handleSwitchPaymentMethod = () => {
        setNotice(null)
        setPaymentData({
            ...paymentData,
            method: null,
            paymentMethodId: undefined,
            treasuryAccountId: null,
            isTerminalIntegration: false,
        })
    }

    const terminalNotice = notice === "INVOICE_REMINDER" ? null : notice
    // La que dio quien cobra ya se avisó al darla.
    const showsApproval = isApproved ? !!approval.taskId : approval.status !== 'none'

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
                    customerName={customerName}
                    hasManufacturing={lines.some((line) => manufacturingModeOf(line) !== null)}
                    dteType={step > 1 ? dteData.type : undefined}
                    paymentData={step === totalSteps ? {
                        method: (paymentData.method || "NOT_SET") as string,
                        amount: paymentData.amount,
                        creditAssigned: Math.max(0, total - paymentData.amount)
                    } : undefined}
                    deliveryData={stepId === 'payment' ? {
                        ...deliveryData,
                        date: deliveryData.date || undefined
                    } : undefined}
                />
            )}

            <div className="flex-1 flex flex-col min-h-0">
                <div className="flex-1 min-h-0 overflow-y-auto p-6">
                    <>
                        {/* Pending Debts Banner rendered inside Step2_DTE */}

                        {showsApproval && (
                            <Suspense fallback={null}>
                                <POSApprovalCard
                                    state={isApproved ? 'approved' : isWaitingApproval ? 'waiting' : 'required'}
                                    reason={approval.reason}
                                    canDirectApprove={canDirectApprove}
                                    approvalTaskId={approval.taskId}
                                    onAdjust={approval.reset}
                                    onDirectApprove={approval.approveHere}
                                    onRequest={() => void approval.request(creditRequestFormData(sale))}
                                    onCancel={approval.reset}
                                    onVerify={(taskId) => void approval.verify(taskId)}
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
                                            approval.reset()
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

                        {checkout.stepError && (
                            <Banner
                                tone="destructive"
                                icon={FileWarning}
                                title="Verificación requerida"
                                bleed="lg"
                                className="mb-4"
                                onDismiss={checkout.dismissStepError}
                            >
                                {checkout.stepError}
                            </Banner>
                        )}

                        <div className={(showsApproval && !isApproved) || securityErrorMessage ? "opacity-30 pointer-events-none" : ""}>
                            {renderStep()}
                        </div>
                    </>
                </div>
            </div>

            {!isInline && (
                <div className="w-80 border-l hidden lg:block overflow-y-auto">
                    <OrderSummaryCard
                        orderLines={lines}
                        total={total}
                        totalDiscountAmount={totalDiscountAmount}
                        dteType={dteData.type}
                        customer={customer}
                        paymentMethod={paymentData.method}
                        paymentAmount={paymentData.amount}
                    />
                </div>
            )}

            <BaseModal
                open={!!terminalNotice}
                onOpenChange={() => setNotice(null)}
                title="Aviso de Registro Manual"
                size="sm"
            >
                {terminalNotice && (
                    <ManualTerminalNotice
                        reason={terminalNotice}
                        amount={paymentData.amount > 0 ? paymentData.amount : total}
                        totalAmount={total}
                        tenderedAmount={paymentData.tendered}
                        paymentMethodName={paymentData.method ?? undefined}
                        onConfirm={confirmNotice}
                        onCancel={() => setNotice(null)}
                        onSwitchPaymentMethod={handleSwitchPaymentMethod}
                        isLoading={loading}
                        requiresInvoiceReminder={dteData.isPending}
                    />
                )}
            </BaseModal>

            <BaseModal
                open={notice === "INVOICE_REMINDER"}
                onOpenChange={() => setNotice(null)}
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
                            onClick={confirmNotice}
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

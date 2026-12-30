"use client"

import { showApiError } from "@/lib/errors"
import { warnIfFiscalLinkFailed } from "@/lib/fiscal-link"
import { useState, useEffect, useRef, useCallback } from "react"

import { Step2_PurchaseDTE } from "./checkout/Step2_PurchaseDTE"
import { Step3_PurchasePayment } from "./checkout/Step3_PurchasePayment"
import { Step4_Receipt } from "./checkout/Step4_Receipt"
import { PurchaseOrderSummaryCard } from "./checkout/PurchaseOrderSummaryCard"
import { PurchaseProcessSummarySidebar } from "./checkout/PurchaseProcessSummarySidebar"
import { toast } from "sonner"
import { purchasingApi } from "../api/purchasingApi"
import { type CheckoutLine } from "../types"
import { purchaseFormData } from '../utils/purchaseCheckout'
import { usePurchaseCheckoutState } from '../hooks/usePurchaseCheckoutState'
import { shouldKeepIdempotencyKey } from '@/lib/idempotency'
import { generateUuidV4 } from '@/lib/uuid'
import { Step0_Supplier } from "./checkout/Step0_Supplier"
import { Step1_ProductSelection } from "./checkout/Step1_ProductSelection"
import { CheckCircle2, ChevronLeft, ChevronRight, Link2, ShoppingCart } from "lucide-react"
import { useVatRate } from '@/hooks/useVatRate'
import {
    BaseModal,
    DrawerLayout,
    type DrawerLayoutTab,
    CancelButton,
    SubmitButton,
    StatusBadge,
    SkeletonShell,
} from "@/components/shared"
import { formatEntityDisplay } from '@/lib/entity-registry'
import { DocumentRelationsTab, useDocumentRelations, relationsTotal } from "@/features/documents"

interface PurchaseCheckoutWizardProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    /** Líneas de una compra nueva; con `orderId` vienen de la orden. */
    orderLines: CheckoutLine[]
    onComplete: () => void
    initialSupplierId?: string | null
    initialWarehouseId?: string
    /** Borrador que se completa. */
    orderId?: number | null
}

/** Human labels for the checkout steps (used by the wizard counter). */
const PURCHASE_STEP_LABELS: Record<number, string> = {
    1: 'Proveedor',
    2: 'Productos',
    3: 'Documento',
    4: 'Recepción',
    5: 'Pago',
}

const RAIL_COLLAPSED_STORAGE_KEY = 'erpgrafico.purchasing.railCollapsed'

function getStepLabel(stepIndex: number): string {
    return PURCHASE_STEP_LABELS[stepIndex] ?? `Paso ${stepIndex}`
}

/** Cada apertura parte de cero: el estado vive mientras el asistente está abierto. */
export function PurchaseCheckoutWizard(props: PurchaseCheckoutWizardProps) {
    return props.open ? <OpenPurchaseCheckoutWizard {...props} /> : null
}

function OpenPurchaseCheckoutWizard({
    open,
    onOpenChange,
    orderLines,
    onComplete,
    initialSupplierId = null,
    initialWarehouseId = "",
    orderId = null
}: PurchaseCheckoutWizardProps) {
    const { rate } = useVatRate()
    const purchase = usePurchaseCheckoutState({
        orderId, initialSupplierId, initialWarehouseId, initialLines: orderLines,
        onLoadError: (error) => {
            showApiError(error, "Error al cargar la orden")
            // Sin la orden, finalizar crearía una segunda.
            onOpenChange(false)
        },
    })
    const { order, draft, update, dteData, payment, receipt, total } = purchase
    const [step, setStep] = useState(1)
    const [submitting, setSubmitting] = useState(false)
    const loading = submitting || purchase.isLoadingOrder
    const idempotencyKeyRef = useRef<string>(generateUuidV4())

    const [wizardTab, setWizardTab] = useState('checkout')
    const [railCollapsed, setRailCollapsed] = useState(false)

    useEffect(() => {
        try {
            if (window.localStorage.getItem(RAIL_COLLAPSED_STORAGE_KEY) === '1') {
                // eslint-disable-next-line react-hooks/set-state-in-effect -- restore a browser preference after mount to avoid an SSR/client hydration mismatch
                setRailCollapsed(true)
            }
        } catch {
            // Storage can be unavailable
        }
    }, [])

    const toggleRail = useCallback(() => {
        setRailCollapsed((prev) => {
            const next = !prev
            try {
                window.localStorage.setItem(RAIL_COLLAPSED_STORAGE_KEY, next ? '1' : '0')
            } catch {
                // Ignore storage failures
            }
            return next
        })
    }, [])

    // ADR-0215: no hay compras «solo de suscripciones»; los servicios pasan por la recepción,
    // donde cada uno puede iniciar un contrato.
    const totalSteps = 5

    /** Avisa qué falta en el paso; `true` si está completo. */
    const checkStep = (target: number): boolean => {
        const error = purchase.stepError(target)
        if (error) toast.error(error)
        return !error
    }

    const handleStepNext = () => {
        if (checkStep(step)) setStep(step + 1)
    }

    const handleBack = () => setStep(prev => prev - 1)

    const handleFinish = async () => {
        if (!checkStep(1)) {
            setStep(1)
            return
        }
        if (!checkStep(totalSteps)) return

        setSubmitting(true)
        try {
            const formData = purchaseFormData(purchase.checkout, receipt, rate)
            const response = await purchasingApi.createOrder(formData, idempotencyKeyRef.current)
            idempotencyKeyRef.current = generateUuidV4()

            toast.success("Compra procesada correctamente")
            warnIfFiscalLinkFailed(response)
            onComplete()
            onOpenChange(false)
        } catch (error: unknown) {
            // The rejected attempt stays stored under its key: a corrected retry needs a new one or gets 409.
            if (!shouldKeepIdempotencyKey(error)) idempotencyKeyRef.current = generateUuidV4()
            console.error("Checkout error:", error)
            showApiError(error, "Error al procesar la compra")
        } finally {
            setSubmitting(false)
        }
    }

    // Content for a given 1-based step index. Kept as a function so the wizard
    // step definitions (counter + sidebars) and the rendered content stay in sync.
    const renderStepContent = (stepIndex: number): React.ReactNode => {
        switch (stepIndex) {
            case 1:
                return (
                    <Step0_Supplier
                        selectedSupplierId={draft.supplierId}
                        setSelectedSupplierId={purchase.setSupplierId}
                        setSelectedSupplierName={purchase.setSupplierName}
                        selectedWorkOrderId={draft.workOrderId}
                        setSelectedWorkOrderId={(workOrderId) => update({ workOrderId })}
                    />
                )
            case 2:
                return (
                    <Step1_ProductSelection
                        orderLines={draft.lines}
                        setOrderLines={purchase.setLines}
                        selectedWarehouseId={draft.warehouseId}
                        onWarehouseChange={(warehouseId) => update({ warehouseId })}
                        selectedSupplierId={draft.supplierId}
                    />
                )
            case 3:
                return (
                    <Step2_PurchaseDTE
                        dteData={dteData}
                        setDteData={purchase.setDteData}
                        contactId={draft.supplierId}
                        supplierRut={purchase.supplier?.tax_id}
                        total={total}
                        onValidityChange={purchase.setIsFolioValid}
                        onPeriodValidityChange={purchase.setIsPeriodValid}
                    />
                )
            case 4:
                return (
                    <Step4_Receipt
                        receiptData={receipt}
                        subscriptionPeriod={purchase.subscriptionPeriod}
                        awaitsPeriod={purchase.awaitsPeriod}
                        setReceiptData={purchase.setReceipt}
                        orderLines={draft.lines}
                    />
                )
            case 5:
                return <Step3_PurchasePayment paymentData={payment} setPaymentData={purchase.setPayment} total={total} />
            default:
                return null
        }
    }

    const effectiveOrderId = order?.id ?? orderId
    const { data: relationsData } = useDocumentRelations('purchasing.purchaseorder', effectiveOrderId)

    const handleStepClick = (targetIndex0: number) => {
        const targetStep = targetIndex0 + 1
        if (targetStep === step) return
        if (targetStep < step) {
            setStep(targetStep)
        } else if (targetStep === step + 1) {
            handleStepNext()
        }
    }

    const checkoutContent = (
        <div className="flex-1 flex flex-col min-h-0 overflow-y-auto p-6">
            {loading ? (
                <SkeletonShell isLoading ariaLabel="Cargando orden" className="space-y-4">
                    <div className="h-10 w-1/3 rounded-md bg-muted" />
                    <div className="h-32 rounded-md bg-muted" />
                    <div className="h-20 rounded-md bg-muted" />
                </SkeletonShell>
            ) : renderStepContent(step)}
        </div>
    )

    const checkoutTabs: DrawerLayoutTab[] | undefined = effectiveOrderId ? [
        {
            value: 'checkout',
            label: 'Compra',
            icon: ShoppingCart,
            noPadding: true,
            className: 'overflow-hidden flex flex-col flex-1 min-h-0',
            content: checkoutContent,
        },
        {
            value: 'relations',
            label: 'Relaciones',
            icon: Link2,
            badge: relationsTotal(relationsData),
            noPadding: true,
            hideLeftRail: true,
            hideRightRail: true,
            className: 'mt-0 px-6 pt-4 pb-8',
            content: <DocumentRelationsTab label="purchasing.purchaseorder" id={effectiveOrderId} />,
        },
    ] : undefined

    return (
        <BaseModal
            open={open}
            onOpenChange={onOpenChange}
            asDialog
            variant="wizard"
            size="full"
            hideScrollArea
            headerClassName="border-b border-border"
            footerClassName="border-t border-border"
            // Un clic fuera del modal no debe descartar la compra a medio ingresar.
            onInteractOutside={(event) => event.preventDefault()}
            icon={ShoppingCart}
            title={
                order
                    ? formatEntityDisplay('purchasing.purchaseorder', order as unknown as Record<string, unknown>)
                    : "Nueva Orden de Compra"
            }
            description={
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span className="font-mono font-bold text-primary">
                        {String(step).padStart(2, '0')} / {String(totalSteps).padStart(2, '0')}
                    </span>
                    <span>·</span>
                    <span className="font-semibold text-foreground">
                        {getStepLabel(step)}
                    </span>
                    {purchase.supplierName && (
                        <>
                            <span>·</span>
                            <span className="truncate">{purchase.supplierName}</span>
                        </>
                    )}
                </div>
            }
            headerActions={
                order ? (
                    <div className="flex items-center gap-2">
                        <StatusBadge status={order.status} variant="badge" />
                    </div>
                ) : undefined
            }
            footer={
                <PurchaseCheckoutFooter
                    isCheckout={wizardTab === 'checkout'}
                    isFirstStep={step === 1}
                    isLastStep={step === totalSteps}
                    loading={loading}
                    blocked={step === 3 && !dteData.isPending && !dteData.pickedFiscalMatchId && (!purchase.isFolioValid || !purchase.isPeriodValid)}
                    onClose={() => onOpenChange(false)}
                    onBack={handleBack}
                    onNext={handleStepNext}
                    onFinish={handleFinish}
                />
            }
        >
            <DrawerLayout
                leftRail={
                    <PurchaseProcessSummarySidebar
                        currentStep={step}
                        totalSteps={totalSteps}
                        supplierName={purchase.supplierName}
                        warehouseName={purchase.warehouseName}
                        dteType={step > 2 ? dteData.type : undefined}
                        receiptData={step > 3 ? receipt : undefined}
                        paymentData={step > 4 ? {
                            method: (payment.payments?.length ?? 0) > 1 ? 'Varios medios' : payment.method,
                            amount: payment.amount,
                            pendingDebt: total - payment.amount
                        } : undefined}
                        collapsed={railCollapsed}
                        onToggleCollapsed={toggleRail}
                        onStepClick={handleStepClick}
                    />
                }
                leftRailRaw
                leftRailWidth={railCollapsed ? "w-14" : "w-64"}
                activeTab={wizardTab}
                onTabChange={setWizardTab}
                noPadding
                tabs={checkoutTabs}
                rightRail={
                    <PurchaseOrderSummaryCard
                        orderLines={draft.lines}
                        total={total}
                        dteType={dteData.type}
                    />
                }
                rightRailCollapsible
                rightRailStorageKey="erpgrafico.drawer.sidebar.purchase_checkout"
                rightRailWidth="w-80"
            >
                {!checkoutTabs && checkoutContent}
            </DrawerLayout>
        </BaseModal>
    )
}

interface PurchaseCheckoutFooterProps {
    /** `false` en la pestaña de relaciones, que solo se cierra. */
    isCheckout: boolean
    isFirstStep: boolean
    isLastStep: boolean
    loading: boolean
    /** El documento no deja avanzar (folio usado o período cerrado). */
    blocked: boolean
    onClose: () => void
    onBack: () => void
    onNext: () => void
    onFinish: () => Promise<void>
}

function PurchaseCheckoutFooter({ isCheckout, isFirstStep, isLastStep, loading, blocked, onClose, onBack, onNext, onFinish }: PurchaseCheckoutFooterProps) {
    if (!isCheckout) {
        return (
            <div className="flex items-center justify-end w-full">
                <CancelButton onClick={onClose}>
                    Cerrar
                </CancelButton>
            </div>
        )
    }
    return (
        <div className="flex items-center justify-between w-full">
            {isFirstStep ? (
                <CancelButton onClick={onClose} disabled={loading}>
                    Cancelar
                </CancelButton>
            ) : (
                <CancelButton onClick={onBack} disabled={loading}>
                    <ChevronLeft className="mr-1.5 h-3.5 w-3.5" />
                    Atrás
                </CancelButton>
            )}
            {isLastStep ? (
                <SubmitButton
                    onClick={onFinish}
                    disabled={loading}
                    loading={loading}
                    icon={CheckCircle2}
                    className="bg-success hover:bg-success/90 text-success-foreground"
                >
                    Finalizar Compra
                </SubmitButton>
            ) : (
                <SubmitButton onClick={onNext} disabled={loading || blocked} loading={loading} icon={ChevronRight}>
                    Siguiente
                </SubmitButton>
            )}
        </div>
    )
}

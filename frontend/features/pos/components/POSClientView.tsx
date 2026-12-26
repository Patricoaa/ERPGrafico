"use client"

import { getErrorMessage, showApiError } from "@/lib/errors"
import { formatMoney } from '@/lib/money'
import { getDomainConceptTitle } from "@/lib/entity-registry"
import { useState, useRef, useEffect, useCallback, useMemo } from 'react'
import { useReactToPrint } from 'react-to-print'
import { useSearchParams } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import { invalidateCrossFeature } from '@/lib/invalidation'
import dynamic from 'next/dynamic'
import { Button } from '@/components/ui/button'
import { ActionConfirmModal, PrintableReceipt, BaseModal, StepHeader, SummaryPanelLayout, fadeInClass } from '@/components/shared'
import { inventoryApi, type ProductCategory } from '@/features/inventory'
import { useVatRate } from '@/hooks/useVatRate'
import { netFromGross } from '@/lib/vat'
import { useDeviceContext } from '@/hooks/useDeviceContext'
import { FileText, BarChart3, Save, Lock, ArrowRightLeft, Check, Printer, Package, Percent, Tag, ShoppingBasket } from 'lucide-react'

import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Switch } from '@/components/ui/switch'
import { Blobatar } from '@/components/ui/blobatar'
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from '@/components/ui/tooltip'
import { toast } from 'sonner'
import { posApi } from '../api/posApi'
import * as Validation from '@/features/pos/utils/validation'
import { cn } from "@/lib/utils"
import { isPOSProductDisabled } from '@/features/pos/utils/product-availability'
import { isOpenPriceItem } from '@/features/pos/utils/effectivePrice'

import { usePOS } from '@/features/pos/contexts/POSProvider'
import { useAuth } from '@/contexts/AuthContext'
import {
    useProducts,
    useCart,
    useStockValidation,
    useDrafts,
    useDraftSync,
    useReopenOwnDraft,
    useDraftAutosave,
    usePosDocumentScan,
    useCanOperateCash,
    type SyncDraft
} from '@/features/pos/hooks'
import { CheckoutDocumentsList } from './CheckoutDocumentsList'
import { type CheckoutResponse, type SaleOrderLine, type CheckoutDTEData, type CheckoutPaymentData, type CheckoutDeliveryData, type CheckoutWizardState, SalesCheckoutWizardView, type SalesCheckoutWizardViewHandle } from '@/features/sales'
import type { CartItem as CartItemType, Product, WizardState } from '../types'
import type { TransactionData } from '@/types/transactions'
import { type DraftCart } from './DraftCartsClientView'
import { formatDraftNumber, resolveDraftStatus, resolveDraftPhase, statusToneBg, statusToneText } from '../utils/draft-status'

import { CategoryDropdown, CategoryFilter, ProductGrid, SearchBar } from '@/components/selectors/ProductGridPicker'
import { Cart } from './Cart'
import { POSCheckoutHeader } from './POSCheckoutHeader'
import { useOperatorGate } from '../operator'
import { POSLayoutSkeleton } from './skeletons/POSLayoutSkeleton'

// Shared components
import { SessionControl, type SessionControlHandle } from '@/features/pos/components/SessionControl'
import { SessionOpenView } from '@/features/pos/components/SessionOpenView'
import { POSTopBar } from '@/features/pos/components/flow/POSTopBar'
import { POSIdleScreen, POSLiveTimeInfo } from '@/features/pos/components/flow/POSIdleScreen'
import { useIdle } from '@/features/pos/hooks/useIdle'
import { ticketScanOrderId } from '@/features/pos/utils/ticketScanOrderId'
import { findProductByCode } from '@/features/pos/utils/findProductByCode'
import { useKeyboardScan } from '@/features/documents'
import { ScannerFeedback, type ScannerFeedbackHandle } from '@/features/pos/components/ScannerFeedback'
import { PricingUtils } from '@/lib/pricing-utils'
import { SalesOrdersModal } from '@/features/pos/components/SalesOrdersModal'
import { AdvancedContactSelector } from '@/components/selectors/AdvancedContactSelector'
import { Label } from '@/components/ui/label'
import { useTouchMode } from '@/hooks/useTouchMode'
import { useServerDate } from '@/hooks/useServerDate'

// Lazy-loaded components
const POSVariantSelectorModal = dynamic(
    () => import('@/features/pos/components/POSVariantSelectorModal').then(mod => ({ default: mod.POSVariantSelectorModal })),
    { ssr: false }
)

const DraftCartsClientView = dynamic(
    () => import('@/features/pos/components/DraftCartsClientView').then(mod => ({ default: mod.DraftCartsClientView })),
    { ssr: false }
)

const NumpadModal = dynamic(
    () => import('@/components/shared').then(mod => ({ default: mod.NumpadModal })),
    { ssr: false }
)

/** Inactividad antes de mostrar el protector de pantalla del POS. */
const POS_IDLE_TIMEOUT_MS = 5 * 60 * 1000

export function POSClientView() {
    const {
        currentSession,
        setCurrentSession,
        selectedCustomerId,
        setSelectedCustomerId,
        defaultCustomerId,
        items,
        totals,
        loading,
        uoms,
        currentDraftId,
        setCurrentDraftId,
        wizardState,
        setWizardState,
        updateItem,
        totalDiscountAmount,
        setTotalDiscountAmount,
        posMode,
        setPosMode,
        products,
    } = usePOS()

    const { isTouchMode, toggleTouchMode } = useTouchMode()
    const { isDesktop } = useDeviceContext()
    const { dateString } = useServerDate()

    const { user } = useAuth()
    const canOperateCash = useCanOperateCash()
    // #233: solo quien abrió la sesión de POS o un superusuario puede cerrarla (el backend lo exige igual).
    const canCloseSession = !!user && (user.is_superuser || user.id === currentSession?.user)

    // Stable onStateChange for the wizard to break feedback loops
    const handleWizardStateChange = useCallback((state: CheckoutWizardState) => {
        setWizardState(state as unknown as WizardState)
    }, [setWizardState])

    const { addProductToCart, updateQuantity, changeVariant, removeFromCart, clearCart, canCheckout, confirmSellable, fetchEffectivePrice } = useCart()
    const { limits: stockLimits, calculateMaxQty } = useStockValidation()
    const { rate, multiplier } = useVatRate()
    const taxRate = rate / 100

    // ── Real-time Sync ──────────────────────────────────────────
    const handleNewDraft = useCallback((draft: SyncDraft) => {
        toast.info(`Nuevo borrador creado`, {
            description: `"${draft.name}" por ${draft.created_by_full_name || 'otro usuario'}`,
            duration: 4000,
        })
    }, [])

    /** Carrito de un cobro cuya respuesta no llegó. Si la venta quedó registrada, su borrador ya no existe:
        hasta que el carrito cambie no se autoguarda, para no tapar ese aviso con otros errores. */
    const [unconfirmedItems, setUnconfirmedItems] = useState<typeof items | null>(null)
    const saleUnconfirmed = unconfirmedItems === items

    const { syncDrafts, acquireLock, releaseLock, getLockInfo, forceSync, browserSessionKey } = useDraftSync({
        posSessionId: (currentSession?.id ?? null) as number | null,
        enabled: !!currentSession?.id,
        onNewDraft: handleNewDraft,
        onDraftUpdated: () => { /* Optional: handle quiet updates */ },
        lockLossExpected: saleUnconfirmed || !!wizardState?.isLoading,
        onSessionStateChange: (status, closedBy) => {
            if (status === 'CLOSED') {
                toast.error("Sesión Cerrada", {
                    description: `La sesión ha sido cerrada por ${closedBy || 'otra caja POS'}.`,
                    duration: 10000, // 10 seconds, enough to see it
                })
                // Update local session state to null to trigger clean UI reset
                setCurrentSession(null)
            }
        }
    })

    const { forget: forgetOperatorPass, release: releaseOperatorPass, ensureOperator, isMultiUser, activePass } = useOperatorGate()
    // En caja multiusuario el menú refleja a quien opera ahora; sin operador, a la cuenta del dispositivo.
    const menuUsername = (isMultiUser && activePass?.operator.username) || user?.username || 'Usuario'
    const { saveDraft, loadDraft, deleteDraft, isSaving, lastSaved, fetchDrafts, releaseCurrentLock } = useDrafts({
        browserSessionKey,
        acquireLock,
        releaseLock,
        forceSync,
    })

    const [, setIsWithdrawing] = useState(false)
    const [withdrawDialogOpen, setWithdrawDialogOpen] = useState(false)
    const [selectedPartnerId, setSelectedPartnerId] = useState<string | null>(null)
    const [, setSelectedPartnerName] = useState<string>("")

    const posContentRef = useRef<HTMLDivElement>(null)
    const handlePrint = useReactToPrint({
        contentRef: posContentRef,
        documentTitle: 'Ticket de Venta',
    })
    const { filteredProducts, categories, searchTerm, setSearchTerm, selectedCategoryId, setSelectedCategoryId, refreshProducts, toggleFavorite } = useProducts()

    const [completedSaleData, setCompletedSaleData] = useState<(TransactionData & Pick<CheckoutResponse, 'documents'>) | null>(null)
    /** Vuelto de la última venta en efectivo; se muestra en el mensaje final. */
    const [completedChange, setCompletedChange] = useState(0)

    useEffect(() => { if (lastSaved) refreshProducts(true) }, [lastSaved, refreshProducts])

    const sessionControlRef = useRef<SessionControlHandle>(null)
    const scannerFeedbackRef = useRef<ScannerFeedbackHandle>(null)
    const queryClient = useQueryClient()
    const searchParams = useSearchParams()

    const [draftsListOpen, setDraftsListOpen] = useState(false)
    const [variantModalOpen, setVariantModalOpen] = useState(false)
    const [selectedProductForVariant, setSelectedProductForVariant] = useState<Product | null>(null)
    /** Línea cuya variante se cambia; `null` si el selector agrega un producto. */
    const [variantEditItem, setVariantEditItem] = useState<CartItemType | null>(null)
    const [numpadOpen, setNumpadOpen] = useState(false)
    const [numpadConfig, setNumpadConfig] = useState<{ itemId: string, field: 'qty' | 'price' | 'discount', initialValue: number } | null>(null)
    const [numpadValue, setNumpadValue] = useState("0")
    const [ordersModalOpen, setOrdersModalOpen] = useState(false)
    // OV abierta por escaneo de su código (o del de una OT): el modal de órdenes va directo a ella.
    const [scannedOrderId, setScannedOrderId] = useState<number | null>(null)
    const { handleScanEnter } = usePosDocumentScan()
    const handleOrdersModalChange = (open: boolean) => {
        setOrdersModalOpen(open)
        if (!open) setScannedOrderId(null)
    }
    const [, setIsSharedSession] = useState(false)
    const draftLoadedFromUrl = useRef(false)
    const checkoutWizardRef = useRef<SalesCheckoutWizardViewHandle>(null)

    const checkoutTotalSteps = 4 + (Validation.requiresManufacturingStep(items) ? 1 : 0)
    const isCheckoutLastStep = posMode === 'CHECKOUT' && (wizardState?.step ?? 0) >= checkoutTotalSteps

    const handleCheckoutNext = useCallback(() => {
        checkoutWizardRef.current?.goNext()
    }, [])

    const handleCheckoutBack = useCallback(() => {
        checkoutWizardRef.current?.goBack()
    }, [])

    const handleCheckoutFinish = useCallback(() => {
        checkoutWizardRef.current?.finishCheckout()
    }, [])

    const currentOrderLines = useMemo(() => items.map(item => ({
        product: item.id,
        id: item.id,
        product_name: item.name,
        description: item.name,
        quantity: item.qty,
        uom: item.uom || 0,
        uom_name: item.uom_name,
        unit_price: item.unit_price_gross,
        unit_price_net: item.unit_price_net,
        unit_price_gross: item.unit_price_gross,
        tax_rate: (item as unknown as Record<string, unknown>).tax_rate as number ?? rate,
        discount_amount: item.discount_amount,
        discount_percentage: item.discount_percentage,
        total_gross: item.total_gross,
        product_type: item.product_type,
        manufacturing_data: item.manufacturing_data,
        has_bom: item.has_bom,
        allows_immediate_delivery: item.allows_immediate_delivery,
        mfg_enable_prepress: item.mfg_enable_prepress,
        mfg_enable_press: item.mfg_enable_press,
        mfg_enable_postpress: item.mfg_enable_postpress,
        qty_available: item.qty_available,
        track_inventory: item.track_inventory,
        manufacturable_quantity: item.manufacturable_quantity,
        code: item.code,
        internal_code: item.internal_code,
    })), [items, rate])

    useEffect(() => {
        if (typeof window !== 'undefined') {
            requestAnimationFrame(() => setIsSharedSession(!!localStorage.getItem('shared_pos_session_id')))
        }
    }, [currentSession])

    useEffect(() => {
        const dIdStr = searchParams.get('draftId')
        if (dIdStr && currentSession?.id && !loading && !draftLoadedFromUrl.current) {
            const dId = parseInt(dIdStr); if (!isNaN(dId)) {
                draftLoadedFromUrl.current = true
                setTimeout(() => loadDraft(dId).then((loaded) => { if (loaded) setPosMode('CHECKOUT') }), 500)
            }
        }
    }, [searchParams, currentSession?.id, loading, loadDraft, setPosMode])

    // Reloading the page reopens the draft this tab had open (P2-21).
    useReopenOwnDraft({
        sessionId: currentSession?.id,
        ready: !loading,
        currentDraftId,
        itemsCount: items.length,
        posMode,
        hasUrlDraft: !!searchParams.get('draftId'),
        loadDraft,
        setPosMode,
    })

    useDraftAutosave({
        session: currentSession,
        items,
        customerId: selectedCustomerId,
        wizardState,
        loading: loading || saleUnconfirmed,
        save: () => saveDraft(undefined, true),
    })

    // 5. Sync selected customer FROM wizard state TO POS context
    useEffect(() => {
        const wCustId = wizardState?.selectedCustomerId
        if (wCustId && wCustId.toString() !== selectedCustomerId?.toString()) {
            const parsed = parseInt(wCustId.toString());
            if (!isNaN(parsed) && parsed !== selectedCustomerId) {
                // Use rAF to decouple state updates
                requestAnimationFrame(() => {
                    if (parsed !== selectedCustomerId) {
                        setSelectedCustomerId(parsed)
                    }
                })
            }
        }
    }, [wizardState?.selectedCustomerId, selectedCustomerId, setSelectedCustomerId])

    const handleProductClick = (product: Product) => {
        if (product.has_variants && product.variants_count === 0) {
            toast.error(`${product.name}: no tiene variantes disponibles para venta`)
            return
        }
        if (product.has_variants && isPOSProductDisabled(product)) {
            toast.error(`${product.name}: sin existencias`)
            return
        }
        if (product.has_variants) {
            setVariantEditItem(null); setSelectedProductForVariant(product); setVariantModalOpen(true)
        } else addProductToCart(product)
    }

    const handleChangeVariant = (cartItemId: string) => {
        const item = items.find(i => i.cartItemId === cartItemId)
        if (item?.parent_template == null) return
        // La plantilla puede no estar en la lista cargada (otra categoría): basta su id y lo que comparte con la variante.
        const template = filteredProducts.find(p => p.id === item.parent_template)
            ?? { id: item.parent_template, code: '', name: item.name, category: item.category, product_type: item.product_type }
        setVariantEditItem(item); setSelectedProductForVariant(template); setVariantModalOpen(true)
    }

    // Tras esperar al servidor, el carrito pudo cambiar: se agrega con la versión vigente del manejador.
    const productClickRef = useRef(handleProductClick)
    useEffect(() => { productClickRef.current = handleProductClick })

    /** Resuelve un escaneo (o el Enter del buscador): documento ERP → modal de órdenes; si no, producto por código exacto. */
    const resolveScannedText = async (raw: string, fromSearch: boolean) => {
        const handled = await handleScanEnter(raw, {
            onOrder: (id) => {
                if (fromSearch) setSearchTerm("")
                setScannedOrderId(id)
                setOrdersModalOpen(true)
                scannerFeedbackRef.current?.triggerSuccess()
            },
            onError: (message) => {
                if (fromSearch) setSearchTerm("")
                toast.error(message)
                scannerFeedbackRef.current?.triggerError()
            },
        })
        if (handled) return
        let exact = findProductByCode(filteredProducts, raw)
        // Fuera de la lista cargada (otra categoría, una variante): el servidor conoce todos los códigos.
        if (!exact) {
            try {
                exact = ((await inventoryApi.getProductByCode(raw)) as unknown as Product | null) ?? undefined
            } catch (error) {
                showApiError(error, "No se pudo buscar el código")
            }
        }
        if (exact) { productClickRef.current(exact); if (fromSearch) setSearchTerm(""); scannerFeedbackRef.current?.triggerSuccess(); return }
        if (fromSearch && filteredProducts.length === 1) { handleProductClick(filteredProducts[0]); setSearchTerm(""); scannerFeedbackRef.current?.triggerSuccess(); return }
        // Escaneo sin foco en el buscador y sin coincidencia en la lista cargada: se deja como búsqueda para que el servidor lo resuelva.
        if (!fromSearch) setSearchTerm(raw)
        scannerFeedbackRef.current?.triggerError()
    }

    const handleSearchEnter = async () => {
        const raw = searchTerm.trim()
        if (raw) await resolveScannedText(raw, true)
    }

    // El lector escribe donde esté el foco: fuera del buscador (tras un clic en el carrito, un botón…) el escaneo
    // se captura en la ventana. Solo en la vista de productos y sin un modal abierto encima.
    useKeyboardScan((scanned) => {
        if (posMode !== 'SHOPPING' || document.querySelector('[role="dialog"], [role="alertdialog"]')) return false
        void resolveScannedText(scanned.trim(), false)
        return true
    })

    const handleOpenNumpad = (itemId: string, field: 'qty' | 'price' | 'discount', currentVal: number) => {
        setNumpadConfig({ itemId, field, initialValue: currentVal }); setNumpadValue(currentVal.toString()); setNumpadOpen(true)
    }

    const handleNumpadConfirm = (value: number) => {
        if (!numpadConfig) return
        if (numpadConfig.itemId === 'cart') { if (numpadConfig.field === 'discount') setTotalDiscountAmount(value) }
        else {
            if (numpadConfig.field === 'qty') updateQuantity(numpadConfig.itemId, value)
            else if (numpadConfig.field === 'price') handleItemPriceChange(numpadConfig.itemId, value)
            else if (numpadConfig.field === 'discount') {
                const item = items.find(i => i.cartItemId === numpadConfig.itemId)
                if (item) {
                    const totalBefore = item.qty * item.unit_price_gross
                    const percent = totalBefore > 0 ? (value / totalBefore) * 100 : 0
                    handleItemDiscountChange(numpadConfig.itemId, value, percent)
                }
            }
        }
        setNumpadOpen(false)
    }

    const handleItemUomChange = async (itemId: string, uomId: number, uomName: string) => {
        const item = items.find(i => i.cartItemId === itemId); if (!item) return
        // Precio abierto (ADR-0163): se conserva el ingresado; un error deja la línea como estaba.
        if (isOpenPriceItem(item, products)) {
            updateItem(itemId, { uom: uomId, uom_name: uomName })
            return
        }
        const price = await fetchEffectivePrice(item, item.qty, uomId)
        if (!price) return
        const prices = price.kind === "fixed" ? price : { net: item.unit_price_net, gross: item.unit_price_gross }
        updateItem(itemId, { uom: uomId, uom_name: uomName, unit_price_net: prices.net, unit_price_gross: prices.gross, total_net: PricingUtils.calculateLineNet(item.qty, prices.net), total_gross: Math.round(item.qty * prices.gross) })
    }

    const handleItemPriceChange = (itemId: string, priceGross: number) => {
        const item = items.find(i => i.cartItemId === itemId); if (!item) return
        const linePricing = PricingUtils.calculateLineFromGross(item.qty, priceGross, item.discount_amount || 0, taxRate)
        updateItem(itemId, { unit_price_net: netFromGross(priceGross, multiplier), unit_price_gross: priceGross, total_net: linePricing.net, total_gross: linePricing.gross })
    }

    const handleItemDiscountChange = (itemId: string, amount: number, percent: number) => {
        const item = items.find(i => i.cartItemId === itemId); if (!item) return
        const linePricing = PricingUtils.calculateLineFromGross(item.qty, item.unit_price_gross, amount, taxRate)
        updateItem(itemId, { discount_amount: amount, discount_percentage: percent, total_net: linePricing.net, total_gross: linePricing.gross })
    }

    const handleConfirmSale = async () => {
        const check = canCheckout(); if (!check.valid) { toast.error(check.error); return }
        const priced = Validation.canConfigureOrder(items); if (!priced.allowed) { toast.error(priced.reason); return }

        // Pre-save draft if it doesn't exist yet to avoid the "flash" when auto-save assigns an ID later
        if (!currentDraftId) {
            await saveDraft(undefined, true)
        }

        setWizardState({ step: 1, isQuickSale: false }); setPosMode('CHECKOUT')
    }

    // El retiro de socio es una transacción propia: en caja multiusuario pide operador antes de abrirse.
    const handleWithdrawClick = async () => {
        const identified = currentDraftId
            ? await ensureOperator('PARTNER_WITHDRAWAL', { type: 'sales.draftcart', id: currentDraftId })
            : true
        if (identified) setWithdrawDialogOpen(true)
    }

    const handleWithdraw = async () => {
        if (!currentDraftId) {
            toast.error("Guarde el carrito como borrador primero o espere a la sincronización automática.")
            return
        }

        if (!selectedPartnerId) {
            toast.error("Debe seleccionar un socio para realizar el retiro.")
            return
        }

        setIsWithdrawing(true)
        try {
            const data = await posApi.withdrawDraft(currentDraftId, {
                pos_session_id: currentSession?.id,
                partner_id: selectedPartnerId,
            })
            toast.success((data as Record<string, unknown>).message as string || "Retiro procesado exitosamente")
            setWithdrawDialogOpen(false)
            setSelectedPartnerId(null)
            setSelectedPartnerName("")

            // Cleanup POS state
            forgetOperatorPass() // el retiro consumió su pase en el backend
            await releaseCurrentLock()
            setCurrentDraftId(null)
            setWizardState(null)
            clearCart()
            await fetchDrafts()
            forceSync()
            setPosMode('SHOPPING')
        } catch (error: unknown) {
            const msg = getErrorMessage(error) || "Error al procesar el retiro"
            toast.error(msg)
        } finally {
            setIsWithdrawing(false)
        }
    }

    const handleLoadDraft = async (draft: SyncDraft | DraftCart) => {
        if (!(await loadDraft(draft.id))) return
        setDraftsListOpen(false)
        if ('wizard_state' in draft && draft.wizard_state?.step) setPosMode('CHECKOUT')
    }

    const handleCheckoutComplete = async (resData: TransactionData | CheckoutResponse) => {
        // Map CheckoutResponse to TransactionData if needed, or just cast if they overlap in usage
        const transactionData = resData as TransactionData & Pick<CheckoutResponse, 'documents'>
        setCompletedSaleData(transactionData)
        const paid = wizardState?.paymentData
        setCompletedChange(paid?.method === 'CASH' && (paid.tendered ?? 0) > paid.amount ? (paid.tendered ?? 0) - paid.amount : 0)
        forgetOperatorPass() // el cobro ya consumió el pase en el backend
        await releaseCurrentLock()
        setCurrentDraftId(null); setWizardState(null); clearCart()
        await fetchDrafts(); invalidateCrossFeature(queryClient, [['sales']])
        forceSync()
        setPosMode('SHOPPING')
    }

    const [handoffOpen, setHandoffOpen] = useState(false)

    /** Vacía el carrito y elimina su borrador, si ya se había guardado. */
    const handleClearCart = async () => {
        if (currentDraftId) await deleteDraft(currentDraftId)
        else await releaseCurrentLock()
        setCurrentDraftId(null); setWizardState(null); clearCart()
        await fetchDrafts()
        forceSync()
        setPosMode('SHOPPING')
    }

    const handleSuspendDraft = async (finalState?: CheckoutWizardState) => {
        try {
            await saveDraft(undefined, true, finalState as unknown as Record<string, unknown> | undefined)
        } catch (error) {
            console.error("Failed to suspend draft", error)
        }
        await releaseCurrentLock()
        setCurrentDraftId(null)
        setWizardState(null)
        clearCart()
        await fetchDrafts()
        forceSync()
        setPosMode('SHOPPING')
        toast.success("Carrito liberado: continúalo desde otro equipo")
    }

    const handleQuickSale = async () => {
        const check = Validation.canQuickSale(items, selectedCustomerId); if (!check.allowed) { toast.error(check.reason); return }

        // Pre-save draft to stabilize ID before entering checkout flow
        if (!currentDraftId) {
            await saveDraft(undefined, true)
        }

        if (!selectedCustomerId && defaultCustomerId) setSelectedCustomerId(defaultCustomerId)
        const hasMfg = items.some(line => line.product_type === 'MANUFACTURABLE')
        const lastStep = 4 + (hasMfg ? 1 : 0)
        setWizardState({ step: lastStep, isQuickSale: true, dteData: { type: 'BOLETA', number: '', date: dateString || new Date().toISOString().split('T')[0], attachment: null, isPending: false }, deliveryData: { type: 'IMMEDIATE', date: null } } as unknown as WizardState)
        setTimeout(() => setPosMode('CHECKOUT'), 0)
    }

    const { idle: screenIdle, wake: wakeScreen } = useIdle(POS_IDLE_TIMEOUT_MS, currentSession !== null)

    const quickSaleEligibility = Validation.canQuickSale(items, selectedCustomerId)
    const configureOrderEligibility = Validation.canConfigureOrder(items)

    if (loading) return <POSLayoutSkeleton />

    // SessionControl sits outside both branches so it stays mounted across open ↔ closed:
    // it resolves the current session and shows the Z report over the opening screen.
    const sessionControl = (
        <SessionControl ref={sessionControlRef} onSessionChange={setCurrentSession} session={currentSession} hideSessionInfo />
    )

    if (currentSession === null) {
        return (
            <>
                <SessionOpenView onSuccess={(session, mode) => sessionControlRef.current?.acceptOpenedSession(session, mode)} />
                {sessionControl}
            </>
        )
    }

    const operatorName = isMultiUser && activePass ? activePass.operator.full_name : null
    const sessionSubtitle = (
        <>
            {operatorName && <>{operatorName} · </>}
            <span className="font-mono tabular-nums">Sesión #{currentSession?.id}</span> · <POSLiveTimeInfo />
        </>
    )

    return (
        <>
        <POSIdleScreen
            open={screenIdle}
            title={currentSession?.terminal_name || "Punto de Venta"}
            subtitle={sessionSubtitle}
            detail={operatorName ? `Operador: ${operatorName}` : undefined}
            onWake={wakeScreen}
        />
        <div className={cn("flex-1 flex flex-col overflow-hidden", fadeInClass({ duration: 500 }))}>
            <POSTopBar
                title={currentSession?.terminal_name || "Punto de Venta"}
                subtitle={currentSession ? sessionSubtitle : undefined}
                progress={<div className="w-full max-w-3xl"><POSCheckoutHeader /></div>}
                actions={<>
                    {(() => {
                        // Prioritize current draft in quick view
                        const quickDrafts = [...syncDrafts].slice(0, 5)
                        if (currentDraftId && !quickDrafts.find(d => d.id === currentDraftId)) {
                            const current = syncDrafts.find(d => d.id === currentDraftId)
                            if (current) {
                                quickDrafts.unshift(current)
                                quickDrafts.pop()
                            }
                        }

                        return syncDrafts.length > 0 && (
                            <div className={cn("hidden lg:flex items-center gap-1 mr-2 max-w-[40vw] overflow-x-auto no-scrollbar", fadeInClass({ zoom: true, duration: 300 }))}>
                                {quickDrafts.map(d => {
                                    const lockInfo = getLockInfo(d.id)
                                    const lockedByOther = lockInfo.isLocked && !lockInfo.isOwnLock
                                    const isOwnLock = lockInfo.isOwnLock
                                    const isCurrent = currentDraftId === d.id
                                    const draftNumber = formatDraftNumber(d)

                                    // Resolve status for this draft
                                    const status = resolveDraftStatus(d, { isOwnLock })

                                    // Build tooltip with all relevant info
                                    const tooltipParts: string[] = []
                                    if (d.name) tooltipParts.push(`Borrador: ${d.name}`)
                                    if (d.customer_name) tooltipParts.push(`Cliente: ${d.customer_name}`)
                                    const phase = resolveDraftPhase(d)
                                    if (phase) tooltipParts.push(`Fase: ${phase.label}`)
                                    tooltipParts.push(`Items: ${d.item_count}`)
                                    tooltipParts.push(`Total: ${new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', minimumFractionDigits: 0 }).format(d.total_gross)}`)
                                    if (status) tooltipParts.unshift(status.label)
                                    const tooltip = tooltipParts.join('\n')

                                    // Background color based on status tone
                                    const bgClass = status ? statusToneBg(status.tone) : "bg-muted/20"
                                    const textClass = status ? statusToneText(status.tone) : "text-muted-foreground"

                                    return (
                                        <TooltipProvider key={d.id} delayDuration={200}>
                                            <Tooltip>
                                                <TooltipTrigger asChild>
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        className={cn(
                                                            "h-control-lg min-w-[40px] px-2 text-2xs font-medium transition-all duration-300 gap-1.5 relative rounded-sm flex-nowrap",
                                                            isCurrent
                                                                ? "bg-primary/5 border-primary shadow-card border-solid ring-1 ring-primary/20"
                                                                : "border-dashed",
                                                            bgClass,
                                                            textClass,
                                                            isSaving && isCurrent && "animate-pulse opacity-70 motion-reduce:animate-none",
                                                            lockedByOther && "border-destructive/40 opacity-60"
                                                        )}
                                                        onClick={() => handleLoadDraft(d)}
                                                        aria-label={tooltip}
                                                    >
                                                        <span className="font-mono tabular-nums">{draftNumber}</span>
                                                        {status && (
                                                            <status.icon
                                                                className={`h-3.5 w-3.5 shrink-0 ${statusToneText(status.tone)}`}
                                                                aria-hidden="true"
                                                            />
                                                        )}
                                                    </Button>
                                                </TooltipTrigger>
                                                <TooltipContent side="top" className="max-w-[300px] text-xs">
                                                    {tooltip}
                                                </TooltipContent>
                                            </Tooltip>
                                        </TooltipProvider>
                                    )
                                })}
                                {currentDraftId === null && items.length > 0 && (
                                    <span className="h-10 border border-dashed border-muted-foreground/30 text-4xs px-2 opacity-50 bg-muted/20 flex items-center justify-center rounded-sm text-muted-foreground uppercase font-bold tracking-widest flex-shrink-0">
                                        Nuevo...
                                    </span>
                                )}
                            </div>
                        )
                    })()}
                    <TooltipProvider delayDuration={0}>
                    <DropdownMenu>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <DropdownMenuTrigger asChild>
                                    <Button
                                        size="icon"
                                        variant="outline"
                                        className="relative rounded-md hover:bg-accent hover:text-accent-foreground transition-all duration-200 active:scale-95 border-0 bg-transparent shadow-none"
                                        aria-label="Abrir menú de usuario"
                                    >
                                        <Blobatar name={menuUsername} className="h-full w-full rounded-md bg-transparent" />
                                    </Button>
                                </DropdownMenuTrigger>
                            </TooltipTrigger>
                            <TooltipContent side="bottom">
                                Menú
                            </TooltipContent>
                        </Tooltip>
                        <DropdownMenuContent align="end" className="w-56">
                            <DropdownMenuLabel className="font-normal py-3">
                                <div className="flex flex-col">
                                    <p className="text-sm font-bold text-foreground">{isMultiUser && activePass ? activePass.operator.full_name : (user?.first_name ? `${user.first_name} ${user.last_name || ''}`.trim() : (user?.username || 'Usuario'))}</p>
                                    {isMultiUser && (
                                        <p className="text-3xs uppercase text-muted-foreground">Caja multiusuario</p>
                                    )}
                                    <p className="text-3xs uppercase text-muted-foreground">{user?.groups?.[0]?.name || ''}</p>
                                    {currentSession?.id && (
                                        <p className="text-3xs font-mono font-bold text-primary mt-1">Sesión #{currentSession.id}</p>
                                    )}
                                </div>
                            </DropdownMenuLabel>
                            <DropdownMenuSeparator />
                            <div className="flex items-center justify-between px-2 py-1.5">
                                <span className="text-xs font-medium">Modo Táctil</span>
                                <Switch checked={isTouchMode} onCheckedChange={toggleTouchMode} />
                            </div>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => setOrdersModalOpen(true)}><FileText className="mr-2 h-4 w-4" />{getDomainConceptTitle('ov', true)}</DropdownMenuItem>
                            <DropdownMenuItem disabled={!canOperateCash} onClick={() => sessionControlRef.current?.showMoveDialog()}><ArrowRightLeft className="mr-2 h-4 w-4" />Movimiento de Fondo</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => sessionControlRef.current?.showXReport()}><BarChart3 className="mr-2 h-4 w-4" />Reporte de la Sesión</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => setDraftsListOpen(true)}><Save className="mr-2 h-4 w-4" />Ver Borradores</DropdownMenuItem>
                            {canCloseSession && (
                                <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem onClick={() => sessionControlRef.current?.requestCloseSession()} className="text-destructive focus:text-destructive">
                                        <Lock className="mr-2 h-4 w-4" />
                                        Cerrar sesión de POS
                                    </DropdownMenuItem>
                                </>
                            )}
                        </DropdownMenuContent>
                    </DropdownMenu>
                    </TooltipProvider>
                </>}
            />

            <SummaryPanelLayout
                main={<>
                    {posMode === 'SHOPPING' ? (
                        <div key="shop" className={cn("flex-1 flex flex-col min-h-0", fadeInClass({ from: "left", duration: 300, ease: "premium" }))}>
                            <div className="surface-panel flex-1 flex flex-col min-h-0 p-3">
                                <div className="pb-2">
                                    <StepHeader title="Productos" description="Busque o escanee los productos para agregarlos al carrito." icon={ShoppingBasket} />
                                </div>
                                <div className="space-y-2 pb-2">
                                    <SearchBar
                                        className="bg-muted/50 hover:bg-muted/70 focus-within:bg-muted/70"
                                        value={searchTerm}
                                        onChange={setSearchTerm}
                                        onEnter={handleSearchEnter}
                                        rightAction={isDesktop ? (
                                            <CategoryDropdown
                                                categories={categories}
                                                selectedCategoryId={selectedCategoryId}
                                                onSelectCategory={setSelectedCategoryId}
                                            />
                                        ) : undefined}
                                    />
                                    {!isDesktop && (
                                        <CategoryFilter
                                            categories={categories}
                                            selectedCategoryId={selectedCategoryId}
                                            onSelectCategory={setSelectedCategoryId}
                                        />
                                    )}
                                </div>
                                <div className="flex-1 min-h-0 overflow-hidden"><ProductGrid products={filteredProducts} categories={categories} limits={stockLimits} isProductDisabled={(p) => isPOSProductDisabled(p as unknown as Product)} onProductClick={(p) => handleProductClick(p as unknown as Product)} onToggleFavorite={toggleFavorite} /></div>
                            </div>
                        </div>
                    ) : (
                        <div key={currentDraftId || 'checkout-new'} className={cn("surface-panel flex-1 flex flex-col min-h-0 overflow-hidden", fadeInClass({ from: "right", duration: 300, ease: "premium" }))}>
                            <SalesCheckoutWizardView
                                ref={checkoutWizardRef}
                                key={currentDraftId || 'checkout-new'}
                                order={null}
                                orderLines={currentOrderLines as unknown as SaleOrderLine[]}
                                total={totals.total_gross}
                                totalDiscountAmount={totalDiscountAmount}
                                onComplete={(data) => handleCheckoutComplete(data as unknown as TransactionData | CheckoutResponse)}
                                onCancel={() => setPosMode('SHOPPING')}
                                onBeforeCharge={confirmSellable}
                                onChargeUnconfirmed={(unconfirmed) => setUnconfirmedItems(unconfirmed ? items : null)}
                                onSuspend={(state) => handleSuspendDraft(state)}
                                initialCustomerId={selectedCustomerId?.toString() || (wizardState?.isQuickSale ? defaultCustomerId?.toString() : undefined)}
                                posSessionId={currentSession?.id}
                                terminalId={currentSession?.terminal}
                                terminalDeviceId={currentSession?.terminal_details?.payment_terminal_device ?? null}
                                quickSale={wizardState?.isQuickSale}
                                initialStep={wizardState?.step}
                                initialDteData={wizardState?.dteData as unknown as CheckoutDTEData}
                                initialPaymentData={wizardState?.paymentData as unknown as CheckoutPaymentData}
                                initialDeliveryData={wizardState?.deliveryData as unknown as CheckoutDeliveryData}
                                initialApprovalTaskId={wizardState?.approvalTaskId}
                                initialIsWaitingApproval={wizardState?.isWaitingApproval}
                                initialIsApproved={wizardState?.isApproved}
                                initialDraftId={currentDraftId}
                                onStateChange={handleWizardStateChange}
                                isInline
                                touchMode={isTouchMode}
                            />
                        </div>
                    )}
                </>}
                summary={
                    <Cart
                        items={items}
                        products={filteredProducts}
                        uoms={uoms}
                        limits={stockLimits}
                        totals={totals}
                        loading={loading}
                        currentDraftId={currentDraftId}
                        saving={isSaving}
                        canQuickSale={quickSaleEligibility}
                        canConfigureOrder={configureOrderEligibility}
                        onItemQuantityChange={updateQuantity}
                        onItemUomChange={handleItemUomChange}
                        onItemPriceChange={handleItemPriceChange}
                        onItemRemove={removeFromCart}
                        onItemChangeVariant={handleChangeVariant}
                        onOpenNumpad={handleOpenNumpad}
                        onQuickSale={handleQuickSale}
                        onWithdrawClick={() => { void handleWithdrawClick() }}
                        onConfirmSale={handleConfirmSale}
                        totalDiscountAmount={totalDiscountAmount}
                        onTotalDiscountChange={setTotalDiscountAmount}
                        posMode={posMode}
                        onCheckoutBack={handleCheckoutBack}
                        onCheckoutNext={handleCheckoutNext}
                        onCheckoutFinish={handleCheckoutFinish}
                        onCancel={() => setPosMode('SHOPPING')}
                        onHandoff={() => setHandoffOpen(true)}
                        onClear={() => { void handleClearCart() }}
                        autoSaveStatus={isSaving ? 'saving' : lastSaved ? 'synced' : 'idle'}
                        isLastStep={isCheckoutLastStep}
                        checkoutLoading={false}
                        paymentMethod={wizardState?.paymentData?.method}
                        paymentAmount={wizardState?.paymentData?.amount}
                        payments={wizardState?.paymentData?.payments?.map((p: { method: string; amount: number }) => ({ method: p.method, amount: p.amount }))}
                    />
                }
            />

            <POSVariantSelectorModal open={variantModalOpen} onOpenChange={setVariantModalOpen} product={selectedProductForVariant} onSelect={v => { void (variantEditItem ? changeVariant(variantEditItem.cartItemId, v) : addProductToCart(v)) }} editingItem={variantEditItem} calculateMaxQty={calculateMaxQty} categories={categories as unknown as ProductCategory[]} />
            <DraftCartsClientView open={draftsListOpen} onOpenChange={setDraftsListOpen} posSessionId={currentSession?.id || null} currentDraftId={currentDraftId} onLoadDraft={handleLoadDraft} showTrigger={false} syncDrafts={syncDrafts} getLockInfo={getLockInfo} />
            <NumpadModal
                open={numpadOpen}
                onOpenChange={setNumpadOpen}
                title={numpadConfig?.field === 'qty' ? "Cantidad" : numpadConfig?.field === 'discount' ? "Descuento" : "Precio"}
                icon={numpadConfig?.field === 'qty' ? Package : numpadConfig?.field === 'discount' ? Percent : Tag}
                value={numpadValue}
                onChange={setNumpadValue}
                onConfirm={() => handleNumpadConfirm(parseFloat(numpadValue))}
                allowDecimal
                mode={numpadConfig?.field === 'qty' ? "number" : "currency"}
            />
            <ScannerFeedback ref={scannerFeedbackRef} />
            <SalesOrdersModal open={ordersModalOpen} onOpenChange={handleOrdersModalChange} posSessionId={currentSession?.id} initialOrderId={scannedOrderId} />

            <BaseModal
                open={!!completedSaleData}
                onOpenChange={(open) => { if (!open) setCompletedSaleData(null) }}
                size="sm"
                title={
                    <div className="flex flex-col items-center w-full">
                        <div className="mx-auto bg-primary text-primary-foreground p-4 rounded-full mb-4 shadow-card">
                            <Check className="h-10 w-10 stroke-[3px]" />
                        </div>
                        <span className="text-xl font-black tracking-tight text-center text-foreground">¡Venta Exitosa!</span>
                    </div>
                }
                footer={
                    <div className="flex flex-col sm:flex-row gap-3 w-full mt-4">
                        <Button
                            className="flex-1 h-control-lg rounded-sm text-sm font-black uppercase tracking-widest bg-primary hover:bg-primary/90 shadow-card group"
                            onClick={() => {
                                handlePrint();
                                setCompletedSaleData(null);
                            }}
                        >
                            <Printer className="mr-3 h-5 w-5 group-hover:scale-110 transition-transform" />
                            Imprimir
                        </Button>
                        <Button
                            variant="outline"
                            className="flex-1 h-control-lg border-primary/20 text-sm font-black hover:bg-primary/5 rounded-sm text-lg font-black"
                            onClick={() => setCompletedSaleData(null)}
                        >
                            Cerrar
                        </Button>
                    </div>
                }
            >
                {completedChange > 0 && (
                    <div className="mb-4 rounded-md border border-border bg-muted/40 p-4 text-center" role="status">
                        <p className="text-sm text-muted-foreground">Vuelto a entregar</p>
                        <p className="text-4xl font-bold tabular-nums text-foreground">{formatMoney(completedChange)}</p>
                    </div>
                )}
                <p className="mb-4 text-center text-sm text-muted-foreground">
                    ¿Desea imprimir el comprobante?
                </p>

                <CheckoutDocumentsList documents={completedSaleData?.documents} />

                {/* Hidden Receipt for Printing */}
                {completedSaleData && (
                    <PrintableReceipt
                        ref={posContentRef}
                        data={{
                            ...(completedSaleData.sale_order_detail as TransactionData || completedSaleData),
                            terminal_name: currentSession?.terminal_name
                        }}
                        currentType={completedSaleData.sale_order_detail ? "sale_order" : "invoice"}
                        mainTitle="Ticket de Venta"
                        scanOrderId={ticketScanOrderId(completedSaleData)}
                        subTitle={(completedSaleData as unknown as Record<string, unknown>)?.client_name as string || "Cliente Contado"}
                    />
                )}
            </BaseModal>

            <ActionConfirmModal
                open={handoffOpen}
                onOpenChange={setHandoffOpen}
                onConfirm={() => handleSuspendDraft(wizardState as unknown as CheckoutWizardState | undefined)}
                title="Continuar en otro equipo"
                variant="warning"
                confirmText="Liberar y continuar"
                description="Esta acción liberará el carrito y podrás editarlo desde otro equipo."
            />

            {/* Partner Withdrawal Confirmation */}
            <ActionConfirmModal
                open={withdrawDialogOpen}
                onOpenChange={(open) => {
                    setWithdrawDialogOpen(open)
                    if (!open) {
                        void releaseOperatorPass('PARTNER_WITHDRAWAL') // cancelado: el pase no queda vivo
                        setSelectedPartnerId(null)
                        setSelectedPartnerName("")
                    }
                }}
                onConfirm={handleWithdraw}
                title="Confirmar Retiro de Socio"
                variant="warning"
                confirmText="Confirmar Retiro"
                disabled={!selectedPartnerId}
                description={
                    <>
                        <p className="mb-4">
                            Se registrará un retiro de stock por concepto de <strong>Retiro de Utilidades</strong>.
                            Esta acción descontará el inventario inmediatamente y no genera factura ni boleta.
                        </p>
                        <div className="space-y-1.5">
                            <Label className="text-xs font-medium text-foreground">Seleccionar Socio <span className="text-destructive">*</span></Label>
                            <AdvancedContactSelector
                                value={selectedPartnerId}
                                onChange={setSelectedPartnerId}
                                onSelectContact={(c) => setSelectedPartnerName(c.name)}
                                isPartnerOnly={true}
                                placeholder="Buscar socio..."
                            />
                        </div>
                    </>
                }
            />
        </div>
        {sessionControl}
        </>
    )
}

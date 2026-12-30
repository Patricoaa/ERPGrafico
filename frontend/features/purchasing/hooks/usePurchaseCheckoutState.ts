'use client'

import { useCallback, useEffect, useEffectEvent, useState, type SetStateAction } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { PaymentData } from '@/features/treasury'
import { useSingleContact } from '@/hooks/useContactSearch'
import { useDteDraft } from '@/hooks/useDteDraft'
import { useServerDate } from '@/hooks/useServerDate'
import { useVatRate } from '@/hooks/useVatRate'
import { staleTime } from '@/lib/query-config'
import { purchasingApi } from '../api/purchasingApi'
import type { CheckoutLine, DTEData, PurchaseOrderAPI, ReceiptData } from '../types'
import {
    draftOfOrder, dteOfOrder, isExemptDte, newPurchaseDraft, purchaseStepError, type PurchaseCheckout, type PurchaseDraft,
} from '../utils/purchaseCheckout'
import { purchaseTotals } from '../utils/purchaseTotals'
import { PURCHASING_KEYS } from './queryKeys'

interface PurchaseCheckoutStateOptions {
    orderId: number | null
    initialLines: CheckoutLine[]
    initialSupplierId: string | null
    initialWarehouseId: string
    onLoadError: (error: unknown) => void
}

const NEW_INVOICE: DTEData = { type: 'FACTURA', number: '', date: '', attachment: null, isPending: false }
const NO_PAYMENT: PaymentData = { method: null, amount: 0, treasuryAccountId: null, paymentMethodId: null, isPending: false }

/** El pago sigue al total. Los montos repartidos eran para el total anterior. */
const payFor = (total: number, data: PaymentData): PaymentData =>
    data.payments ? { ...data, payments: undefined, method: null, amount: total } : { ...data, amount: total }

/** Todo lo que se va completando en el asistente de compra, y qué falta en cada paso. */
export function usePurchaseCheckoutState({ orderId, initialLines, initialSupplierId, initialWarehouseId, onLoadError }: PurchaseCheckoutStateOptions) {
    const { dateString } = useServerDate()
    const { rate } = useVatRate()

    const [order, setOrder] = useState<PurchaseOrderAPI | null>(null)
    const [draft, setDraft] = useState(() => newPurchaseDraft(initialLines, initialSupplierId, initialWarehouseId))
    const update = useCallback((change: Partial<PurchaseDraft>) => setDraft((prev) => ({ ...prev, ...change })), [])
    // Estables: el paso del proveedor los usa en el efecto que propone el proveedor por defecto.
    const setSupplierId = useCallback((supplierId: string | null) => update({ supplierId }), [update])
    const setSupplierName = useCallback((supplierName: string) => update({ supplierName }), [update])
    const [dteData, setDteData] = useDteDraft(NEW_INVOICE, dateString)
    const [isFolioValid, setIsFolioValid] = useState(true)
    const [isPeriodValid, setIsPeriodValid] = useState(true)

    const onLoaded = useEffectEvent((loaded: PurchaseOrderAPI) => {
        setOrder(loaded)
        setDraft(draftOfOrder(loaded, rate))
        setDteData((prev) => ({ ...prev, ...dteOfOrder(loaded) }))
    })
    const onFailed = useEffectEvent(onLoadError)
    useEffect(() => {
        if (!orderId) return
        let active = true
        purchasingApi.getOrder(orderId).then(
            (loaded) => { if (active) onLoaded(loaded) },
            (error: unknown) => { if (active) onFailed(error) },
        )
        return () => { active = false }
    }, [orderId])

    const { total } = purchaseTotals(
        draft.lines.map((line) => ({ quantity: Number(line.quantity || line.qty), unitCost: Number(line.unit_cost) })),
        isExemptDte(dteData.type) ? 0 : rate,
    )
    // Lo ingresado vale para el total que se veía; si este cambia, se vuelve a proponer.
    const [entered, setEntered] = useState<{ data: PaymentData; total: number | null }>({ data: NO_PAYMENT, total: null })
    const payment = entered.total === total ? entered.data : payFor(total, entered.data)

    const { contact: supplier } = useSingleContact(draft.supplierId)
    const { data: warehouse } = useQuery({
        queryKey: PURCHASING_KEYS.checkoutWarehouse(draft.warehouseId),
        queryFn: () => purchasingApi.getWarehouse(draft.warehouseId),
        enabled: !!draft.warehouseId,
        staleTime: staleTime.reference,
    })

    // ADR-0257: el servicio de un contrato se recibe en la fecha de su período. Si aún no llega,
    // la recepción queda diferida y la registra la tarea diaria.
    const subscriptionPeriod = order?.subscription_period ?? null
    const awaitsPeriod = !!subscriptionPeriod && !!dateString && subscriptionPeriod > dateString
    const chosenReceipt: ReceiptData = { ...draft.receipt, warehouseId: draft.warehouseId || undefined }

    const checkout: PurchaseCheckout = { order, draft, dteData, isFolioValid, isPeriodValid, payment }

    return {
        checkout,
        ...checkout,
        isLoadingOrder: !!orderId && !order,
        update, setSupplierId, setSupplierName,
        setLines: (value: SetStateAction<CheckoutLine[]>) =>
            setDraft((prev) => ({ ...prev, lines: typeof value === 'function' ? value(prev.lines) : value })),
        total,
        supplier,
        supplierName: supplier?.name ?? draft.supplierName,
        warehouseName: String(warehouse?.name ?? (order?.warehouse_name || '')),
        setDteData, setIsFolioValid, setIsPeriodValid,
        setPayment: (data: PaymentData) => setEntered({ data, total }),
        subscriptionPeriod, awaitsPeriod,
        receipt: awaitsPeriod ? { ...chosenReceipt, type: 'DEFERRED' as const } : chosenReceipt,
        setReceipt: (value: SetStateAction<ReceiptData>) => {
            const { warehouseId, ...receipt } = typeof value === 'function' ? value(chosenReceipt) : value
            update({ receipt, ...(warehouseId && { warehouseId }) })
        },
        stepError: (step: number) => purchaseStepError(step, checkout),
    }
}

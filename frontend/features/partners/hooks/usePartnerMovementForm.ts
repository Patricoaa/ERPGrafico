'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { usePartners } from '@/features/contacts'
import { useTreasuryAccounts } from '@/features/settings'
import { today } from '@/lib/date-presets'
import { showApiError } from '@/lib/errors'
import { useOnOpen } from './useOnOpen'
import { usePartnerAssetEntry } from './usePartnerAssetEntry'
import { usePartnerWarehouses } from './usePartnerAssets'

/** Qué se aporta o se retira: dinero o bienes del inventario. */
export type PartnerMovementMethod = 'CASH' | 'ASSETS'

export interface PartnerCashData {
    amount: string
    treasuryAccountId: string
    date: string
    description: string
}

interface UsePartnerMovementFormOptions {
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess?: () => void
    initialPartnerId?: string
    /** Importe y referencia con que parte el movimiento en efectivo. */
    initialCash?: Pick<PartnerCashData, 'amount' | 'description'>
}

/** Listas, borrador y envío que comparten los asistentes de aporte y de retiro de socios. */
export function usePartnerMovementForm({ open, onOpenChange, onSuccess, initialPartnerId = '', initialCash }: UsePartnerMovementFormOptions) {
    const { partners, isLoading: partnersLoading } = usePartners()
    const { data: warehouses = [], isLoading: warehousesLoading } = usePartnerWarehouses(open)
    const { data: treasuryAccounts = [], isLoading: accountsLoading } = useTreasuryAccounts(open)

    const emptyCash = (): PartnerCashData => ({
        amount: '', description: '', ...initialCash, treasuryAccountId: '', date: today().from,
    })
    const [partnerId, setPartnerId] = useState(initialPartnerId)
    const [method, setMethod] = useState<PartnerMovementMethod>('CASH')
    const [cashData, setCashData] = useState(emptyCash)
    const [isCompleting, setIsCompleting] = useState(false)
    const assets = usePartnerAssetEntry()

    const restart = () => {
        setPartnerId(initialPartnerId)
        setMethod('CASH')
        setCashData(emptyCash())
        assets.reset()
    }
    useOnOpen(open, restart, restart)

    /** Envía el movimiento; si falla, avisa y deja el asistente abierto. */
    const submit = async (send: () => Promise<unknown>, messages: { success: string; error: string }) => {
        setIsCompleting(true)
        try {
            await send()
            toast.success(messages.success)
            onSuccess?.()
            onOpenChange(false)
        } catch (error) {
            showApiError(error, messages.error)
        } finally {
            setIsCompleting(false)
        }
    }

    return {
        partners,
        selectedPartner: partners.find((p) => p.id.toString() === partnerId),
        warehouses,
        treasuryAccounts,
        isLoading: open && (partnersLoading || warehousesLoading || accountsLoading),
        partnerId,
        setPartnerId,
        method,
        setMethod,
        cashData,
        updateCash: (change: Partial<PartnerCashData>) => setCashData((prev) => ({ ...prev, ...change })),
        assets,
        isCompleting,
        submit,
    }
}

export type PartnerMovementForm = ReturnType<typeof usePartnerMovementForm>

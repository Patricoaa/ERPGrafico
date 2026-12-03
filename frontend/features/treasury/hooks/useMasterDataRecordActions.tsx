"use client"

import { useMemo, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { useGlobalModals } from "@/components/providers"
import { useArchiveRecordAction } from "@/features/_shared"
import type { BankActionsCtx } from "../components/bankActions"
import type { PaymentMethodActionsCtx } from "../components/paymentMethodActions"
import type { Bank, PaymentMethod } from "../types"
import { useBanks, usePaymentMethods } from "./useMasterData"

/** Banco: confirmation and mutation of its archive/restore, for the drawer's ⋮ (ADR-0171). */
export function useBankRecordActions(bank: Bank | null | undefined): { ctx: BankActionsCtx; dialogs: ReactNode } {
    const { openEntity } = useGlobalModals()
    const router = useRouter()
    const { archiveBank, restoreBank } = useBanks()
    const archive = useArchiveRecordAction<Bank>({
        label: "treasury.bank",
        isActive: (b) => b.is_active,
        name: (b) => b.name,
        toggle: async (b, is_active) => { await (is_active ? restoreBank(b.id) : archiveBank(b.id)) },
    })
    const { request } = archive
    const ctx = useMemo<BankActionsCtx>(() => ({
        onView: (id) => router.push(`/treasury/bank-center/${id}/overview`),
        onEdit: (b) => openEntity("treasury.bank", b.id, b),
        onArchive: () => { if (bank) request(bank) },
        onRestore: () => { if (bank) request(bank) },
    }), [router, openEntity, request, bank])
    return { ctx, dialogs: archive.dialog }
}

/** Método de pago: confirmation and mutation of its archive/restore, for the drawer's ⋮ (ADR-0171). */
export function usePaymentMethodRecordActions(): { ctx: PaymentMethodActionsCtx; dialogs: ReactNode } {
    const { openEntity } = useGlobalModals()
    const { archiveMethod } = usePaymentMethods()
    const archive = useArchiveRecordAction<PaymentMethod>({
        label: "treasury.paymentmethod",
        isActive: (m) => m.is_active,
        name: (m) => m.name,
        toggle: async (m, is_active) => { await archiveMethod({ id: m.id, is_active }) },
    })
    const ctx = useMemo<PaymentMethodActionsCtx>(
        () => ({ onEdit: (m) => openEntity("treasury.paymentmethod", m.id, m), onArchive: archive.request }),
        [openEntity, archive.request],
    )
    return { ctx, dialogs: archive.dialog }
}

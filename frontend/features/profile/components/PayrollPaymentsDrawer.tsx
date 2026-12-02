"use client"

import * as React from "react"
import { EntityDrawer } from "@/features/_shared"
import { Collection, useEntityCollection } from "@/components/entity-view"
import { unifiedPaymentEntity, unifiedPaymentViews, type UnifiedPayment } from "../entity-view/unifiedPayment.entity"
import type { Payroll } from "@/types/hr"

interface PayrollPaymentsDrawerProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    payroll: Payroll | null
    allPayments: UnifiedPayment[]
}

export function PayrollPaymentsDrawer({ open, onOpenChange, payroll, allPayments }: PayrollPaymentsDrawerProps) {
    const payments = React.useMemo(
        () => (payroll ? allPayments.filter((p) => p.payroll_display_id === payroll.display_id) : []),
        [payroll, allPayments],
    )

    const collection = useEntityCollection(unifiedPaymentEntity, { rows: payments }, { pagination: { mode: "none" } })

    const record = React.useMemo(() => (payroll ? { id: payroll.id } : null), [payroll])
    const identityOptions = React.useMemo(() => ({
        overrideTitle: `Pagos — ${payroll?.display_id ?? ""}`,
        overrideSubtitle: payroll?.period_label,
    }), [payroll?.display_id, payroll?.period_label])

    return (
        <EntityDrawer
            archetype="ledger"
            label="hr.payroll"
            record={record}
            identityOptions={identityOptions}
            open={open}
            onOpenChange={onOpenChange}
        >
            <Collection.Root collection={collection} label="Pagos de liquidación">
                <Collection.View
                    table={unifiedPaymentViews.table}
                    emptyTitle="Sin pagos registrados"
                    emptyDescription="Esta liquidación no tiene pagos ni anticipos vinculados."
                />
            </Collection.Root>
        </EntityDrawer>
    )
}

"use client"

import { useState } from 'react'
import { CalendarPlus, Lock, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ActionConfirmModal, Banner, Section, SkeletonShell, StatusBadge } from '@/components/shared'
import { useGlobalModals } from '@/components/providers/GlobalModalProvider'
import { useAccountingPeriodStatus } from '../../hooks/useAccountingPeriodStatus'
import { useOnDocumentReturn } from '../../hooks/useOnDocumentReturn'
import type { AccountingPeriodStatus } from '../../api/accountingApi'
import { buildCloseChecklist } from '../../utils/accountingCloseChecklist'
import { accountingCycleState, MONTH_NAMES, type ClosingMonth } from '../../utils/closureModel'

interface AccountingClosingPanelProps {
    year: number
    closing: ClosingMonth
    isBusy: boolean
    onCreatePeriod: () => void
    /** Rejects when the backend refuses; the mutation reports the reason. */
    onClose: (periodId: number) => Promise<unknown>
    onReopen: (periodId: number) => void
    onOpenDeclaration: () => void
}

/** Requisitos cumplidos: la silueta tiene las filas de la lista, sin avisos que quizá no estén (ADR-0247). */
const STATUS_PLACEHOLDER: AccountingPeriodStatus = {
    tax_period_id: null, draft_entries: [], draft_invoices: [], unposted_payrolls: [], unconfirmed_statements: [],
    period_exists: true, period_status: "OPEN", tax_period_closed: true, draft_entries_count: 0, draft_invoices_count: 0,
    payroll_count: 1, payroll_posted_count: 1, reconciliation_count: 1, reconciliation_confirmed_count: 1, is_fully_closable: true,
}

export function AccountingClosingPanel({ year, closing, isBusy, onCreatePeriod, onClose, onReopen, onOpenDeclaration }: AccountingClosingPanelProps) {
    const { acct, month } = closing
    const isClosed = acct?.status === "CLOSED"
    const periodId = acct && !isClosed ? acct.id : 0
    const { status, isLoading, isFetching, error, refetch } = useAccountingPeriodStatus(periodId, periodId > 0)
    const { openEntity } = useGlobalModals()
    const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set())
    const [confirming, setConfirming] = useState(false)
    useOnDocumentReturn(() => { if (periodId > 0) void refetch() })

    const toggle = (key: string) => setExpanded((prev) => {
        const next = new Set(prev)
        if (next.has(key)) next.delete(key)
        else next.add(key)
        return next
    })

    const state = accountingCycleState(closing)
    const monthName = MONTH_NAMES[month - 1]
    const shownStatus = isLoading ? STATUS_PLACEHOLDER : status
    const items = shownStatus && periodId > 0 ? buildCloseChecklist(shownStatus, year, month, onOpenDeclaration) : null
    const canClose = !!status && status.tax_period_closed && status.draft_entries_count === 0 && status.draft_invoices_count === 0

    return (
        <section aria-label="Cierre contable" className="surface-panel space-y-5 p-5">
            <header className="flex flex-wrap items-center gap-3">
                <h2 className="text-base font-bold">Cierre contable</h2>
                <StatusBadge variant="quiet" status={state.key} label={state.label} intent={state.intent} />
                {periodId > 0 && (
                    <Button className="w-full sm:ml-auto sm:w-auto" disabled={!canClose || isBusy || isFetching} onClick={() => setConfirming(true)}>
                        <Lock className="mr-2 h-4 w-4" />
                        Cerrar período contable
                    </Button>
                )}
                {!acct && (
                    <Button className="w-full sm:ml-auto sm:w-auto" disabled={isBusy} onClick={onCreatePeriod}>
                        <CalendarPlus className="mr-2 h-4 w-4" />
                        Iniciar período
                    </Button>
                )}
            </header>

            {!acct ? (
                <p className="text-sm text-muted-foreground">El período se crea al registrar el primer asiento del mes. También puedes iniciarlo ahora.</p>
            ) : isClosed ? (
                <>
                    <p className="text-sm text-muted-foreground">
                        Los asientos y movimientos de inventario de {monthName.toLowerCase()} quedaron bloqueados{acct.closed_by_name ? ` · cerrado por ${acct.closed_by_name}` : ""}.
                    </p>
                    <Button variant="outline" size="sm" disabled={isBusy} onClick={() => onReopen(acct.id)}>
                        <Undo2 className="mr-2 h-4 w-4" />
                        Reabrir período contable
                    </Button>
                </>
            ) : error && !isLoading ? (
                <Banner tone="destructive" actions={<Button variant="outline" size="sm" onClick={() => void refetch()}>Reintentar</Button>}>
                    No se pudo obtener el estado del período.
                </Banner>
            ) : items && (
                <SkeletonShell isLoading={isLoading} ariaLabel="Verificando estado del período" className="space-y-5">
                    <Section.Checklist title="Obligatorios" items={items.required} critical expanded={expanded} onToggle={toggle} onOpenDocument={openEntity} />
                    <Section.Checklist title="Sugeridos" items={items.suggested} critical={false} expanded={expanded} onToggle={toggle} onOpenDocument={openEntity} />
                    {!canClose && !isLoading && <p className="text-xs text-muted-foreground">Resuelve los obligatorios antes de cerrar. Los sugeridos no bloquean.</p>}
                </SkeletonShell>
            )}

            <ActionConfirmModal
                open={confirming}
                onOpenChange={setConfirming}
                onConfirm={async () => { if (periodId > 0) await onClose(periodId) }}
                title={`Cerrar ${monthName.toLowerCase()} ${year}`}
                description="Los asientos y movimientos de inventario del mes quedarán bloqueados."
                confirmText="Cerrar período"
                icon={Lock}
            />
        </section>
    )
}

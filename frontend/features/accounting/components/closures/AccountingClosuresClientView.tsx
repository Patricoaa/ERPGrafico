"use client"

import { useCallback, useMemo, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { ActionConfirmModal, Banner, EmptyState, SkeletonShell } from '@/components/shared'
import { DeclarationWizard, useReopenPeriod as useReopenTaxPeriod, useTaxPeriods, type TaxPeriod } from '@/features/tax'
import { useCreatePanelRoute } from '@/hooks/useCreatePanelRoute'
import { useServerDate } from '@/hooks/useServerDate'
import { useAccountingPeriods } from '../../hooks/useAccountingPeriods'
import { useClosingOverview } from '../../hooks/useClosingOverview'
import { useFiscalYearPreview } from '../../hooks/useFiscalYearPreview'
import { useFiscalYears } from '../../hooks/useFiscalYears'
import { useReopenConfirm } from '../../hooks/useReopenConfirm'
import { canCloseYear, defaultMonth, MONTH_NAMES, nextStep } from '../../utils/closureModel'
import { AccountingClosingPanel } from './AccountingClosingPanel'
import { FiscalYearBar } from './FiscalYearBar'
import { FiscalYearClosingWizard } from './FiscalYearClosingWizard'
import { MonthBar } from './MonthBar'
import { NewFiscalYearWizard } from './NewFiscalYearWizard'
import { TaxClosingPanel } from './TaxClosingPanel'

interface AccountingClosuresClientViewProps {
    externalOpen?: boolean
    onExternalOpenChange?: (open: boolean) => void
}

export function AccountingClosuresClientView({ externalOpen, onExternalOpenChange }: AccountingClosuresClientViewProps) {
    const router = useRouter()
    const pathname = usePathname()
    const searchParams = useSearchParams()
    const today = useServerDate()

    const { fiscalYears, isActionLoading: isYearBusy, closeFiscalYear, reopenFiscalYear, refetch: refetchFiscalYears } = useFiscalYears()
    const { periods, isLoading: isLoadingPeriods, isActionLoading: isPeriodBusy, closePeriod, reopenPeriod, createPeriod } = useAccountingPeriods()
    const { taxPeriods: taxPeriodsRaw, refetch: refetchTaxPeriods } = useTaxPeriods()
    const { reopenPeriod: reopenTaxPeriod, isReopeningPeriod: isTaxBusy } = useReopenTaxPeriod()

    const years = useMemo(() => {
        const taxPeriods = (taxPeriodsRaw as { results?: TaxPeriod[] } | undefined)?.results ?? []
        const all = new Set([...periods, ...taxPeriods, ...fiscalYears].map((p) => p.year))
        return [...all].sort((a, b) => b - a)
    }, [periods, taxPeriodsRaw, fiscalYears])

    const currentYear = today.year || new Date().getFullYear()
    const currentMonth = today.month || new Date().getMonth() + 1
    const requestedYear = Number(searchParams.get('year'))
    const year = years.includes(requestedYear) ? requestedYear : years.includes(currentYear) ? currentYear : (years[0] ?? currentYear)

    const { months, isError, refetch: refetchOverview, refresh } = useClosingOverview(year)

    const requestedMonth = Number(searchParams.get('month'))
    const selected = requestedMonth >= 1 && requestedMonth <= 12
        ? requestedMonth
        : months ? defaultMonth(months, year, { year: currentYear, month: currentMonth }) : currentMonth
    const closing = months?.find((m) => m.month === selected) ?? null

    // Year and month are view state: kept in the URL so a reload returns to the same place.
    const select = useCallback((nextYear: number, month: number | null) => {
        const params = new URLSearchParams(searchParams.toString())
        params.set('year', String(nextYear))
        if (month) params.set('month', String(month))
        else params.delete('month')
        router.replace(`${pathname}?${params.toString()}`, { scroll: false })
    }, [router, pathname, searchParams])

    const newFYPanel = useCreatePanelRoute({ external: { open: externalOpen, onOpenChange: onExternalOpenChange } })

    const [declarationMonth, setDeclarationMonth] = useState<{ id?: number; year: number; month: number } | null>(null)
    const [previewYear, setPreviewYear] = useState<number | null>(null)
    const { entity: preview } = useFiscalYearPreview(previewYear, () => setPreviewYear(null))
    const [confirmingYearReopen, setConfirmingYearReopen] = useState(false)

    const reload = useCallback(() => {
        refresh()
        void refetchTaxPeriods()
    }, [refresh, refetchTaxPeriods])

    const handleReopenTax = useCallback(async (params: { id: number; reason?: string }) => {
        await reopenTaxPeriod(params)
        reload()
    }, [reopenTaxPeriod, reload])

    const { confirmAndExecute: confirmReopenPeriod, dialog: reopenPeriodDialog } = useReopenConfirm(reopenPeriod, { periodType: 'contable' })
    const { confirmAndExecute: confirmReopenTax, dialog: reopenTaxDialog } = useReopenConfirm(handleReopenTax, { periodType: 'tributario (F29)' })

    const handleCreateFY = async (newYear: number) => {
        try {
            await createPeriod({ year: newYear, month: 1 })
            void refetchFiscalYears()
            select(newYear, 1)
            return true
        } catch {
            return false
        }
    }

    const newFiscalYearWizard = (
        <NewFiscalYearWizard
            isOpen={newFYPanel.open}
            onClose={newFYPanel.close}
            onConfirm={handleCreateFY}
            isLoading={isPeriodBusy}
            existingYears={fiscalYears.map((fy) => fy.year)}
            hasOpenPeriods={periods.some((p) => p.status === 'OPEN')}
        />
    )

    if (!isLoadingPeriods && years.length === 0) {
        return (
            <div className="flex flex-1 items-center justify-center">
                <EmptyState
                    context="finance"
                    title="Aún no hay periodos contables"
                    description="Los periodos y cierres se activan automáticamente al registrar el primer asiento contable."
                />
                {newFiscalYearWizard}
            </div>
        )
    }

    const openDeclaration = () => setDeclarationMonth({ id: closing?.tax?.id, year, month: selected })

    return (
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
            <FiscalYearBar
                years={years.length ? years : [year]}
                year={year}
                onYearChange={(next) => select(next, null)}
                months={months}
                isClosed={fiscalYears.find((fy) => fy.year === year)?.status === 'CLOSED'}
                canClose={months ? canCloseYear(months) : false}
                isBusy={isYearBusy}
                onCloseYear={() => setPreviewYear(year)}
                onReopenYear={() => setConfirmingYearReopen(true)}
            />

            {isError ? (
                <Banner tone="destructive" actions={<Button variant="outline" size="sm" onClick={() => void refetchOverview()}>Reintentar</Button>}>
                    No se pudo cargar el estado de los cierres.
                </Banner>
            ) : !months || !closing ? (
                <SkeletonShell isLoading ariaLabel="Cargando cierres" />
            ) : (
                <>
                    <MonthBar
                        months={months}
                        year={year}
                        selected={selected}
                        currentMonth={year === currentYear ? currentMonth : null}
                        onSelect={(month) => select(year, month)}
                    />
                    <div className="flex flex-wrap items-baseline gap-x-3 pt-1">
                        <p className="text-xl font-bold">{MONTH_NAMES[selected - 1]} {year}</p>
                        <p className="text-sm text-muted-foreground">{nextStep(closing)}</p>
                    </div>
                    {/* Keyed by month: expanded rows and open dialogs do not carry over. */}
                    <div key={`${year}-${selected}`} className="grid gap-4 lg:grid-cols-2">
                        <TaxClosingPanel year={year} closing={closing} isBusy={isTaxBusy} onOpenDeclaration={openDeclaration} onReopen={confirmReopenTax} />
                        <AccountingClosingPanel
                            year={year}
                            closing={closing}
                            isBusy={isPeriodBusy}
                            onCreatePeriod={() => { void createPeriod({ year, month: selected }).catch(() => undefined) }}
                            onClose={closePeriod}
                            onReopen={confirmReopenPeriod}
                            onOpenDeclaration={openDeclaration}
                        />
                    </div>
                </>
            )}

            {reopenPeriodDialog}
            {reopenTaxDialog}

            <ActionConfirmModal
                open={confirmingYearReopen}
                onOpenChange={setConfirmingYearReopen}
                onConfirm={async () => { await reopenFiscalYear(year); reload() }}
                title={`Reabrir ejercicio ${year}`}
                description="Se reversa el asiento de cierre y se reabre su período contable, el último del año. Si el ejercicio tiene un asiento de apertura antiguo, también se reversa y se reabre enero del siguiente."
                confirmText="Reabrir ejercicio"
                variant="warning"
            />

            <FiscalYearClosingWizard
                isOpen={!!preview}
                onClose={() => setPreviewYear(null)}
                onConfirm={async () => {
                    if (!preview) return
                    // Throws when closing fails (already reported); the wizard stays open to retry.
                    await closeFiscalYear(preview.year)
                    void refetchFiscalYears()
                    reload()
                }}
                year={preview?.year ?? 0}
                preview={preview}
                isLoading={false}
            />

            {/* The wizard stays open after registering or paying; the page reloads when it closes. */}
            <DeclarationWizard
                isOpen={!!declarationMonth}
                onOpenChange={(open) => { if (!open) { setDeclarationMonth(null); reload() } }}
                periodId={declarationMonth?.id}
                year={declarationMonth?.year}
                month={declarationMonth?.month}
                onSuccess={() => { setDeclarationMonth(null); reload() }}
            />

            {newFiscalYearWizard}
        </div>
    )
}

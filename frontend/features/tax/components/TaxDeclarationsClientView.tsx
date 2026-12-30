"use client"
import { formatCurrency } from "@/lib/money"

import type React from "react";
import { useMemo } from "react"
import {
    CheckCircle2,
    AlertCircle,
} from "lucide-react"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { DeclarationWizard } from "@/features/tax/components/DeclarationWizard"

import { useServerDate } from "@/hooks/useServerDate"
import { Collection, useCollectionQuery, useCollectionViewMode, useEntityCollection } from "@/components/entity-view"
import { taxDeclarationActions, type TaxDeclarationActionsCtx } from './taxDeclarationActions'
import { taxPeriodEntity, taxPeriodViews } from '../entity-view/taxPeriod.entity'

import { type TaxPeriod } from "../types"
import { useCreatePanelRoute } from "@/hooks/useCreatePanelRoute"
import { EntityPanelTab, useGlobalModals } from "@/components/providers"
import { Metric, MetricStrip, SkeletonShell } from "@/components/shared"
import { useTaxPeriods } from "../hooks/useTaxQueries"
import { businessTodayDate } from "@/lib/business-date";

interface TaxDeclarationsClientViewProps {
    externalOpen?: boolean
    onExternalOpenChange?: (open: boolean) => void
    createAction?: React.ReactNode
}

export function TaxDeclarationsClientView({ externalOpen, onExternalOpenChange, createAction }: TaxDeclarationsClientViewProps) {
    // Declarar, pagar y cerrar F29 viven en el wizard unificado: cada período lo abre en su pestaña (ADR-0152);
    // esta pestaña de página solo atiende el botón externo (nueva declaración).
    const { openEntity } = useGlobalModals()
    const declarationPanel = useCreatePanelRoute({ external: { open: externalOpen, onOpenChange: onExternalOpenChange } })
    const { taxPeriods: periodsData, isLoading: isLoadingPeriods, error: periodsError, refetch: refetchPeriods } = useTaxPeriods()

    const periods = useMemo(() => ((periodsData as { results?: TaxPeriod[] })?.results ?? []) as TaxPeriod[], [periodsData])
    const isLoading = isLoadingPeriods

    const handleCloseModal = () => {
        declarationPanel.close()
    }

    const handleOpenWizard = (period: TaxPeriod) => openEntity("tax.taxperiod", period.id, period)

    const { serverDate } = useServerDate()

    const query = useCollectionQuery(taxPeriodEntity, { sorting: "client" })
    const { search } = query
    const { filterFn } = search
    const filteredPeriods = useMemo(() => filterFn(periods), [filterFn, periods])

    const latestPeriod = periods.length > 0 ? periods[0] : null
    const currentPeriodDisplay = latestPeriod
        ? `${latestPeriod.month_display} ${latestPeriod.year}`.toUpperCase()
        : (serverDate
            ? format(serverDate, "MMMM yyyy", { locale: es }).toUpperCase()
            : format(businessTodayDate(), "MMMM yyyy", { locale: es }).toUpperCase())
    const isLatestClosed = latestPeriod?.status === 'CLOSED'
    const currentVatToPay = latestPeriod?.declaration_summary?.vat_to_pay || 0

    const taxDeclarationActionsCtx: TaxDeclarationActionsCtx = {
        onOpenF29: handleOpenWizard,
    }

    const { view, onViewChange } = useCollectionViewMode("tax.taxperiod", "card")
    const collection = useEntityCollection(
        taxPeriodEntity,
        // Client-filtered: gate `error` on the unfiltered length, so a filter that matches nothing
        // reads as "no results" rather than "error" (component-entity-view.md §10.2).
        { rows: filteredPeriods, isLoading, error: periods.length === 0 ? periodsError : null, refetch: refetchPeriods, isFiltered: search.isFiltered },
        { pagination: { mode: "none" }, sorting: query.sorting },
    )

    return (
        <div className="flex-1 min-h-0 flex flex-col">
            <div className="mb-6 shrink-0">
                <SkeletonShell isLoading={isLoading} ariaLabel="Cargando períodos tributarios">
                    <MetricStrip label="Resumen tributario">
                        <Metric
                            label="Período Actual"
                            value={currentPeriodDisplay}
                            lead={isLatestClosed ? CheckCircle2 : AlertCircle}
                            tone={isLatestClosed ? "success" : "warning"}
                            context={isLatestClosed ? "Período cerrado" : "Pendiente de declaración"}
                        />
                        <Metric
                            label="IVA por Pagar (Estimado)"
                            value={formatCurrency(currentVatToPay)}
                            context={`Basado en ${latestPeriod?.declaration_summary ? 'declaración registrada' : 'información disponible'}`}
                        />
                        <Metric label="Último Remanente" value={null} context="Información no disponible" />
                    </MetricStrip>
                </SkeletonShell>
            </div>

            <div className="flex-1 min-h-0 flex flex-col">
                <Collection.Root
                    collection={collection}
                    query={query}
                    view={view}
                    onViewChange={onViewChange}
                    onOpen={(period) => { if (period.status === 'OPEN') handleOpenWizard(period) }}
                    actions={taxDeclarationActions.forCollection(taxDeclarationActionsCtx)}
                >
                    <Collection.Toolbar action={createAction} />
                    <Collection.View
                        table={taxPeriodViews.table}
                        card={taxPeriodViews.card}
                        emptyTitle="No se encontraron períodos"
                        onResetFilters={search.clearAll}
                    />
                </Collection.Root>
            </div>
            <EntityPanelTab label="tax.taxperiod" {...declarationPanel.tab}>
                {(open) => (
                    <DeclarationWizard
                        isOpen={open}
                        onOpenChange={(open) => {
                            if (open) return
                            // The wizard stays open while the user registers/pays; refresh on leaving it.
                            refetchPeriods()
                            handleCloseModal()
                        }}
                        onSuccess={() => {
                            refetchPeriods()
                            handleCloseModal()
                        }}
                        existingPeriods={periods}
                    />
                )}
            </EntityPanelTab>

        </div>
    )
}

"use client"

import { EntityPanelTab } from "@/components/providers"
import { useCreatePanelRoute } from "@/hooks/useCreatePanelRoute"
import { useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
    Receipt, CreditCard,
    Gauge,
    TrendingUp, Building2,
} from 'lucide-react'
import {
    AnalyticsPanelContent,
    Metric, MetricStrip,
    EmptyState,
    ToolbarCreateButton,
} from '@/components/shared'
import { formatMoney, formatPercent } from '@/lib/money'
import { Collection, useCollectionAnalytics, useCollectionQuery, useCollectionViewMode, useEntityCollection } from '@/components/entity-view'
import { unbilledChargeEntity, unbilledChargeViews } from '../entity-view/unbilledCharge.entity'
import { useCardAccounts } from '../hooks/useCardAccounts'
import { useBanks } from '../hooks/useMasterData'
import type { PendingChargeRow, UpcomingInstallment, UnbilledItemRow } from '../types'
import { mapToUnbilledItemRows } from './utils'
import { CardPendingChargeDrawer } from './CardPendingChargeDrawer'
import { BillChargesModal } from './BillChargesModal'
import { useSearchParams, usePathname, useRouter } from 'next/navigation'
import { useUnbilledCharges } from '../hooks/useUnbilledCharges'
import { invalidateCrossFeature } from '@/lib/invalidation'
import { useUnbilledAnalyticsData } from "@/features/treasury/hooks/useUnbilledAnalyticsData"
import type { Granularity } from "@/lib/analytics-helpers"
import { Button } from "@/components/ui/button"
import { toDateOnlyISO } from '@/lib/utils'

interface UnbilledChargesClientViewProps {
    /** Banco específico. Si se omite, agrega las tarjetas de todos los bancos. */
    bankId?: number
}

interface UnbilledSummary {
    total: number
    count: number
    charges: number
    installments: number
}

export function UnbilledChargesClientView({
    bankId,
}: UnbilledChargesClientViewProps = {}) {

    const [showBillCharges, setShowBillCharges] = useState(false)
    const analyticsUi = useCollectionAnalytics("cupo")
    const [granularity, setGranularity] = useState<Granularity>("month")
    const queryClient = useQueryClient()
    const searchParams = useSearchParams()
    const pathname = usePathname()
    const router = useRouter()
    // Editar un cargo es estado de la página, no un enlace (ADR-0168).
    const [editChargeId, setEditChargeId] = useState<number | null>(null)

    const bankParam = searchParams.get('bank')
    const selectedBankId = bankParam && !isNaN(Number(bankParam)) ? Number(bankParam) : undefined
    const effectiveBankId = bankId ?? selectedBankId
    const { banks } = useBanks()
    const filterOptions = useMemo(
        () => ({ bank: banks.map((bank) => ({ label: bank.name, value: String(bank.id) })) }),
        [banks],
    )

    const { cardAccounts: creditCardAccounts, isLoading: overviewLoading } = useCardAccounts(effectiveBankId)
    const isAggregate = !bankId

    const chargeFilterOptions = useMemo(
        () => ({ ...filterOptions, card: creditCardAccounts.map((a) => ({ label: a.name, value: String(a.id) })) }),
        [filterOptions, creditCardAccounts],
    )
    const query = useCollectionQuery(unbilledChargeEntity, { filterOptions: chargeFilterOptions, sorting: "client" })
    const { search, groupBy } = query

    const cardFilter = search.filters.card
    const selectedCardId = cardFilter && cardFilter !== 'all' ? Number(cardFilter) : null
    const selectedCardAccount = selectedCardId !== null && creditCardAccounts.some((account) => account.id === selectedCardId)
        ? selectedCardId
        : (bankId ? (creditCardAccounts[0]?.id ?? null) : null)
    const isAllCards = isAggregate && selectedCardAccount === null
    const currentAccount = creditCardAccounts.find(a => a.id === selectedCardAccount)
    const cardAccountName = currentAccount?.name ?? ''
    const currency = currentAccount?.currency ?? 'CLP'

    const cutOffDate = (search.filters.scope ?? 'month') !== 'all' ? toDateOnlyISO(new Date()) : undefined

    const { data: result, isLoading } = useUnbilledCharges({
        cardAccountId: selectedCardAccount ?? undefined,
        bankId: selectedCardAccount ? undefined : effectiveBankId,
        cutOffDate,
        enabled: creditCardAccounts.length > 0,
    })

    const charges = useMemo<PendingChargeRow[]>(() => result?.charges ?? [], [result?.charges])
    const chargeToEdit = useMemo(
        () => editChargeId !== null ? charges.find(c => c.id === editChargeId) ?? null : null,
        [editChargeId, charges],
    )
    const upcomingInstallments = useMemo<UpcomingInstallment[]>(() => result?.upcoming_installments ?? [], [result?.upcoming_installments])
    const summary: UnbilledSummary | undefined = result?.summary
    const forecast = result?.forecast

    const mergedRows = useMemo(
        () => mapToUnbilledItemRows(charges, upcomingInstallments),
        [charges, upcomingInstallments],
    )

    const filteredRows = useMemo(() => {
        // Filtered here: bank, card and scope drive the request, not row keys (`search.filterFn` would match them).
        const { charge_date_from, charge_date_to, search: text } = search.filters
        const needle = text?.toLowerCase()
        return mergedRows.filter(r =>
            (!charge_date_from || r.date >= charge_date_from) &&
            (!charge_date_to || r.date <= charge_date_to) &&
            (!needle || [r.partnerName, r.purchaseOrderDisplayId, r.reference, r.amount].some(v => String(v ?? "").toLowerCase().includes(needle))),
        )
    }, [mergedRows, search.filters])

    // ADR-0158 §5.7: the analytics follow the list's filters unless the scope is "all" (of this page's bank).
    const unfiltered = analyticsUi.open && analyticsUi.scope === "all"
    const { data: allResult } = useUnbilledCharges({ bankId, enabled: unfiltered && creditCardAccounts.length > 0 })
    const analyticsSource = useMemo(() => unfiltered && allResult
        ? { charges: allResult.charges, installments: allResult.upcoming_installments }
        : {
            charges: filteredRows.flatMap(r => r.originalPendingCharge ?? []),
            installments: filteredRows.flatMap(r => r.originalInstallment ?? []),
        }, [unfiltered, allResult, filteredRows])
    const analyticsForecast = unfiltered && allResult ? allResult.forecast : forecast
    const analyticsData = useUnbilledAnalyticsData(analyticsSource.charges, analyticsSource.installments, analyticsForecast, summary, null, granularity)

    // Inject currency so f.money per-row accessor can read it
    const rows: UnbilledItemRow[] = useMemo(
        () => filteredRows.map(r => ({ ...r, currency })),
        [filteredRows, currency],
    )

    const createPanel = useCreatePanelRoute({ enabled: !isAllCards })
    const closeChargePanel = () => {
        setEditChargeId(null)
        if (createPanel.open) createPanel.close()
    }
    const chargePanelTab = {
        id: createPanel.open ? null : chargeToEdit?.id ?? null,
        open: createPanel.open || (!isAllCards && chargeToEdit !== null),
        onClose: closeChargePanel,
    }

    const handleChargeDrawerSuccess = () => {
        closeChargePanel()
        invalidateCrossFeature(queryClient, [['unbilled-charges']])
    }

    const handleAddChargeClick = () => {
        const params = new URLSearchParams(searchParams.toString())
        params.set('modal', 'new')
        router.push(`${pathname}?${params.toString()}`, { scroll: false })
    }

    const handleBillChargesSuccess = () => {
        setShowBillCharges(false)
        invalidateCrossFeature(queryClient, [['unbilled-charges'], ['card-statements']])
        toast.success('Cargos facturados exitosamente')
    }

    const toolbarActions = [
        ...(summary && summary.count > 0 ? [{
            key: 'bill',
            label: 'Facturar Cargos',
            icon: Receipt,
            onClick: () => setShowBillCharges(true),
        }] : []),
    ]

    const chargeTypeDisplayMap = useMemo(() => {
        const map = new Map<string, string>()
        for (const c of analyticsSource.charges) {
            const key = c.charge_type || 'OTHER'
            if (!map.has(key)) map.set(key, c.charge_type_display || key)
        }
        return map
    }, [analyticsSource])

    const chargeTypeSummary = useMemo(() => {
        const colorMap = new Map(analyticsData.chargeTypeDistribution.map(d => [d.id, d.color]))
        const countMap = new Map(analyticsData.chargeTypeDistribution.map(d => [d.id, d.value]))
        return analyticsData.chargeTypeTotal
            .map(d => ({
                id: d.id,
                display: chargeTypeDisplayMap.get(d.id) || d.id,
                count: countMap.get(d.id) ?? 0,
                amount: d.value,
                color: colorMap.get(d.id) ?? 'var(--color-muted-foreground)',
            }))
            .sort((a, b) => b.amount - a.amount)
    }, [analyticsData, chargeTypeDisplayMap])

    const totalInstAmount = useMemo(
        () => analyticsData.upcomingInstallments.reduce((s, i) => s + Number(i.principal_amount), 0),
        [analyticsData.upcomingInstallments],
    )
    const totalInstCount = analyticsData.upcomingInstallments.length

    const usedPercent = analyticsForecast?.credit_limit ? (parseFloat(analyticsForecast.total_used) / parseFloat(analyticsForecast.credit_limit)) * 100 : 0

    // Conserva la tabla como vista de entrada; `?view=` y la preferencia guardada mandan.
    const { view, onViewChange } = useCollectionViewMode("treasury.unbilledcharge", "table")
    const collection = useEntityCollection(
        unbilledChargeEntity,
        { rows, isLoading, isFiltered: search.isFiltered },
        { pagination: groupBy ? { mode: "none" } : { mode: "client" }, groupBy, sorting: query.sorting },
    )

    if (creditCardAccounts.length === 0 && !overviewLoading) {
        return (
            <div className="flex-1 flex items-center justify-center">
                <EmptyState
                    title="No hay tarjetas de crédito"
                    description="Cree una cuenta de tipo Tarjeta de Crédito."
                    icon={CreditCard}
                />
            </div>
        )
    }

    return (
        <div className="flex-1 min-h-0 flex flex-col">
            <Collection.Root
                analytics={analyticsUi}
                collection={collection}
                query={query}
                view={view}
                onViewChange={onViewChange}
                onOpen={(row: UnbilledItemRow) => {
                    if (isAllCards) return
                    if (row.source === 'pending' && row.originalPendingCharge) {
                        setEditChargeId(row.originalPendingCharge.id)
                    }
                }}
            >
                <Collection.Toolbar
                    action={isAllCards ? undefined : (
                        <div className="flex items-center gap-2">
                            <ToolbarCreateButton label="Agregar Cargo" onClick={handleAddChargeClick} />
                            {toolbarActions.map(a => (
                                <Button variant="unstyled"
                                    key={a.key}
                                    type="button"
                                    onClick={a.onClick}
                                    className="inline-flex items-center gap-1.5 rounded-md border border-input bg-background px-3 py-1.5 text-xs font-medium shadow-xs hover:bg-accent hover:text-accent-foreground transition-colors"
                                >
                                    {a.icon && <a.icon className="h-3.5 w-3.5" />}
                                    {a.label}
                                </Button>
                            ))}
                        </div>
                    )}
                />
                <Collection.View
                    table={unbilledChargeViews.table}
                    card={unbilledChargeViews.card}
                    emptyTitle="No hay cargos no facturados"
                    emptyDescription={
                        isAggregate
                            ? 'Los cargos de todas las tarjetas aparecerán aquí antes de ser facturados.'
                            : 'Los cargos de esta tarjeta de crédito aparecerán aquí antes de ser facturados.'
                    }
                    onResetFilters={search.clearAll}
                />
                <Collection.Analytics>
                    <AnalyticsPanelContent
                        entityName="Gestión TC"
                        activeTab={analyticsUi.tab}
                        onTabChange={analyticsUi.onTabChange}
                        granularity={granularity}
                        onGranularityChange={setGranularity}
                        tabs={[
                            {
                                value: 'cupo',
                                label: 'Cupo y Cargos',
                                icon: Gauge,
                                columns: [
                                    {
                                        id: 'cupo-col',
                                        weight: 3,
                                        sections: [
                                            {
                                                id: 'cupo-kpis',
                                                fillRemaining: false,
                                                content: analyticsForecast?.credit_limit ? {
                                                    type: 'custom',
                                                    render: (
                                                        <MetricStrip label="Cupo de la tarjeta">
                                                            <Metric label="Límite de Crédito" value={formatMoney(parseFloat(analyticsForecast.credit_limit))} />
                                                            <Metric label="Total Usado" value={formatMoney(parseFloat(analyticsForecast.total_used))} tone="warning" />
                                                            <Metric label="Disponible" value={formatMoney(parseFloat(analyticsForecast.available_credit ?? '0'))} tone="success" />
                                                            <Metric label="% Usado" value={`${formatPercent(usedPercent, 1)}`} tone="destructive" />
                                                        </MetricStrip>
                                                    ),
                                                } : {
                                                    type: 'custom',
                                                    render: <p className="text-sm text-muted-foreground italic py-4 text-center">Sin datos de cupo</p>,
                                                },
                                            },
                                            {
                                                id: 'cupo-chart',
                                                content: chargeTypeSummary.length > 0 || totalInstCount > 0 ? {
                                                    type: 'chart-card',
                                                    config: {
                                                        title: 'Distribución de Cargos',
                                                        chart: {
                                                            type: 'pie-chart',
                                                            preset: 'card',
                                                            data: [
                                                                ...chargeTypeSummary.map(d => ({ id: d.display, value: d.amount })),
                                                                ...(totalInstCount > 0 ? [{ id: 'Cuotas', value: totalInstAmount }] : []),
                                                            ],
                                                            valueFormat: 'currency',
                                                            showLegend: true,
                                                        },
                                                    },
                                                } : {
                                                    type: 'custom',
                                                    render: <p className="text-sm text-muted-foreground italic py-4 text-center">Sin cargos ni cuotas</p>,
                                                },
                                            },
                                        ],
                                    },
                                ],
                            },
                            {
                                value: 'proyeccion',
                                label: 'Proyección',
                                icon: TrendingUp,
                                columns: [
                                    {
                                        id: 'proy-main',
                                        weight: 2,
                                        sections: [
                                            {
                                                id: 'monthly-new',
                                                content: analyticsData.monthlyNewCharges.length > 0 ? {
                                                    type: 'chart-card',
                                                    config: {
                                                        title: 'Cargos vs Cuotas',
                                                        chart: {
                                                            type: 'bar-chart',
                                                            preset: 'card',
                                                            data: analyticsData.monthlyNewCharges,
                                                            keys: ['charges', 'installments'],
                                                            indexBy: 'month',
                                                            valueFormat: '$,.0f',
                                                        },
                                                    },
                                                } : {
                                                    type: 'custom',
                                                    render: <p className="text-sm text-muted-foreground italic py-4 text-center">Sin datos mensuales</p>,
                                                },
                                            },
                                        ],
                                    },
                                    {
                                        id: 'proy-side',
                                        weight: 1,
                                        sections: [
                                            {
                                                id: 'monthly-proj',
                                                content: analyticsData.monthlyProjection.length > 0 ? {
                                                    type: 'chart-card',
                                                    config: {
                                                        title: 'Proyección Mensual',
                                                        chart: {
                                                            type: 'line-chart',
                                                            preset: 'card',
                                                            data: [{ id: 'Proyectado', data: analyticsData.monthlyProjection.map(m => ({ x: m.month, y: m.total })) }],
                                                            valueFormat: '$,.0f',
                                                        },
                                                    },
                                                } : {
                                                    type: 'custom',
                                                    render: <p className="text-sm text-muted-foreground italic py-4 text-center">Sin proyección disponible</p>,
                                                },
                                            },
                                        ],
                                    },
                                ],
                            },
                            {
                                value: 'proveedores',
                                label: 'Proveedores',
                                icon: Building2,
                                columns: [
                                    {
                                        id: 'prov-main',
                                        weight: 3,
                                        sections: [
                                            {
                                                id: 'partner-bar',
                                                content: analyticsData.topPartners.length > 0 ? {
                                                    type: 'chart-card',
                                                    config: {
                                                        title: 'Top Proveedores por Monto',
                                                        chart: {
                                                            type: 'bar-chart',
                                                            preset: 'card',
                                                            data: analyticsData.topPartners.map(p => ({ partner: p.partner, total: p.total })),
                                                            keys: ['total'],
                                                            indexBy: 'partner',
                                                            valueFormat: '$,.0f',
                                                        },
                                                    },
                                                } : {
                                                    type: 'custom',
                                                    render: <p className="text-sm text-muted-foreground italic py-4 text-center">Sin datos de proveedores</p>,
                                                },
                                            },
                                        ],
                                    },
                                    {
                                        id: 'prov-side',
                                        weight: 2,
                                        sections: [
                                            {
                                                id: 'partner-dist',
                                                content: analyticsData.partnerDistribution.length > 0 ? {
                                                    type: 'chart-card',
                                                    config: {
                                                        title: 'Distribución por Proveedor',
                                                        chart: {
                                                            type: 'pie-chart',
                                                            preset: 'card',
                                                            data: analyticsData.partnerDistribution,
                                                            valueFormat: 'currency',
                                                        },
                                                    },
                                                } : {
                                                    type: 'custom',
                                                    render: <p className="text-sm text-muted-foreground italic py-4 text-center">Sin datos de proveedores</p>,
                                                },
                                            },
                                        ],
                                    },
                                ],
                            },
                        ]}
                    />
                </Collection.Analytics>
            </Collection.Root>

            {/* Editor ligado al contexto de la página (tarjeta, moneda, cargos del período): panel de página con `variant`
                (ADR-0152 §3), no ficha de registro del registro de drawers. */}
            <EntityPanelTab label="treasury.cardpendingcharge" variant="charge" display={chargeToEdit ? "Cargo de tarjeta" : "Nuevo cargo"} {...chargePanelTab}>
                {(open) => (
                    <CardPendingChargeDrawer
                        open={open}
                        onOpenChange={(open) => { if (!open) closeChargePanel() }}
                        cardAccountId={selectedCardAccount ?? 0}
                        cardAccountName={cardAccountName}
                        currency={currency}
                        charge={createPanel.open ? null : chargeToEdit}
                        onSuccess={handleChargeDrawerSuccess}
                    />
                )}
            </EntityPanelTab>

            {showBillCharges && (
                <BillChargesModal
                    cardAccountId={selectedCardAccount ?? 0}
                    cardAccountName={cardAccountName}
                    total={summary?.total || 0}
                    charges={charges}
                    installments={upcomingInstallments}
                    currency={currency}
                    onSuccess={handleBillChargesSuccess}
                    onCancel={() => setShowBillCharges(false)}
                />
            )}
        </div>
    )
}

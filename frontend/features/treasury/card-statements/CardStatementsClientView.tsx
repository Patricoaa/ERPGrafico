"use client"

import { useState, useMemo } from 'react'
import { useSearchParams } from 'next/navigation'
import { CreditCard, Receipt, Gauge, TrendingUp, ShoppingCart } from 'lucide-react'
import type { Granularity } from '@/components/shared'
import { formatMoney, formatPercent } from '@/lib/money'
import {
    AnalyticsPanelContent,
    Metric, MetricStrip,
} from '@/components/shared'
import type { MultiSelectOption } from '@/types/unified-search'
import { Collection, useCollectionAnalytics, useCollectionQuery, useCollectionViewMode, useEntityCollection } from '@/components/entity-view'
import { creditCardStatementEntity, creditCardStatementViews } from '../entity-view/creditCardStatement.entity'
import { useCardStatements } from '../hooks/useCardStatements'
import { useCardAccounts } from '../hooks/useCardAccounts'
import { useBanks } from '../hooks/useMasterData'
import { useGlobalModals } from "@/components/providers"
import { PayStatementModal } from './PayStatementModal'
import { statementActions, type StatementActionsCtx } from './statementActions'
import type { CreditCardStatement } from './types'
import { useStatementsAnalyticsData } from '../hooks/useStatementsAnalyticsData'
import type { CardAnalyticsFilters } from './analyticsTypes'

const ANALYTICS_MONTHS = 24

interface CardStatementsClientViewProps {
    /** Banco específico. Si se omite, agrega las tarjetas de todos los bancos. */
    bankId?: number
}


export function CardStatementsClientView({ bankId }: CardStatementsClientViewProps) {
    const searchParams = useSearchParams()
    const bankParam = searchParams.get("bank")
    const selectedBankId = bankParam && !isNaN(Number(bankParam)) ? Number(bankParam) : undefined
    const effectiveBankId = bankId ?? selectedBankId
    const { banks } = useBanks()
    const filterOptions: Record<string, MultiSelectOption[]> = useMemo(
        () => ({ bank: banks.map((bank) => ({ label: bank.name, value: String(bank.id) })) }),
        [banks],
    )
    const { cardAccounts: creditCardAccounts } = useCardAccounts(effectiveBankId)


    const statementFilterOptions = useMemo(
        () => ({ ...filterOptions, card: creditCardAccounts.map((a) => ({ label: a.name, value: String(a.id) })) }),
        [filterOptions, creditCardAccounts],
    )
    const query = useCollectionQuery(creditCardStatementEntity, { filterOptions: statementFilterOptions, sorting: "client" })
    const { search, groupBy } = query

    const cardFilter = search.filters.card
    const selectedCardId = cardFilter && cardFilter !== 'all' ? Number(cardFilter) : null
    const cardAccountId = selectedCardId !== null && creditCardAccounts.some((account) => account.id === selectedCardId)
        ? selectedCardId
        : (bankId ? (creditCardAccounts[0]?.id ?? null) : null)

    const analyticsUi = useCollectionAnalytics("rendimiento")
    const [granularity, setGranularity] = useState<Granularity>("month")

    const params: Record<string, string> = {}
    if (effectiveBankId) params.bank = String(effectiveBankId)
    if (cardAccountId) params.card_account = String(cardAccountId)

    // ADR-0158 §5.7: the analytics follow the list's filters unless the scope is "all" (of this page's bank).
    const { status, cutoff_from, cutoff_to, search: searchText } = search.filters
    if (status) params.status = status
    const analyticsFilters: CardAnalyticsFilters = analyticsUi.scope === "all"
        ? (bankId ? { bank: String(bankId) } : {})
        : { ...params, cutoff_from, cutoff_to, search: searchText }
    // Without dates the figures cover a rolling window, not every statement: the charts say so.
    const period = analyticsFilters.cutoff_from || analyticsFilters.cutoff_to ? undefined : `Últimos ${ANALYTICS_MONTHS} meses`
    const hubData = useStatementsAnalyticsData(analyticsFilters, ANALYTICS_MONTHS, granularity, analyticsUi.open)

    const { data: statements = [], isLoading, isError } = useCardStatements(
        Object.keys(params).length > 0 ? params : undefined,
    )

    const filteredStatements = useMemo(() => {
        // Filtered here: the bank and card filters drive the request, not row keys (`search.filterFn` would match them).
        const { cutoff_from, cutoff_to, search: text } = search.filters
        const needle = text?.toLowerCase()
        return statements.filter(s =>
            (!cutoff_from || s.cut_off_date >= cutoff_from) &&
            (!cutoff_to || s.cut_off_date <= cutoff_to) &&
            (!needle || [s.display_id, s.billed_amount].some(v => String(v ?? "").toLowerCase().includes(needle))),
        )
    }, [statements, search.filters])

    // ADR-0152: el detalle de cada estado abre su pestaña; pagar es una acción de esta página, no un enlace (ADR-0168).
    const { openEntity } = useGlobalModals()
    const openStatement = (id: number) => openEntity("treasury.creditcardstatement", id, statements.find(s => s.id === id))
    const [payStatement, setPayStatement] = useState<CreditCardStatement | null>(null)

    const actionsCtx: StatementActionsCtx = {
        onPay: (stmt) => setPayStatement(stmt),
        onViewDetail: (id) => openStatement(id),
    }


    // Conserva la tabla como vista de entrada; `?view=` y la preferencia guardada mandan.
    const { view, onViewChange } = useCollectionViewMode("treasury.creditcardstatement", "table")
    const collection = useEntityCollection(
        creditCardStatementEntity,
        { rows: filteredStatements, isLoading, error: isError, isFiltered: search.isFiltered },
        {
            pagination: groupBy ? { mode: "none" } : { mode: "client" },
            groupBy,
            sorting: query.sorting,
        },
    )

    return (
        <div className="flex-1 min-h-0 flex flex-col">
            <Collection.Root
                analytics={analyticsUi}
                collection={collection}
                query={query}
                view={view}
                onViewChange={onViewChange}
                actions={statementActions.forCollection(actionsCtx)}
                onOpen={(stmt: CreditCardStatement) => openStatement(stmt.id)}
            >
                <Collection.Toolbar />
                <Collection.View
                    table={creditCardStatementViews.table}
                    card={creditCardStatementViews.card}
                    emptyTitle="No hay estados de cuenta"
                    emptyDescription="Los estados de cuenta de la tarjeta de crédito aparecerán aquí."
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
                                value: 'rendimiento',
                                label: 'Rendimiento',
                                icon: TrendingUp,
                                columns: [
                                    {
                                        id: 'col-evolution',
                                        weight: 3,
                                        sections: [
                                            {
                                                id: 'payment-evolution',
                                                content: hubData.paymentEvolutionChart[0]?.data.some(d => d.y > 0) ? {
                                                    type: 'chart-card',
                                                    config: {
                                                        title: 'Evolución de Pagos',
                                                        subtitle: period,
                                                        chart: {
                                                            type: 'line-chart',
                                                            preset: 'card',
                                                            data: hubData.paymentEvolutionChart,
                                                            valueFormat: '$,.0f',
                                                        },
                                                    },
                                                } : {
                                                    type: 'custom',
                                                    render: <p className="text-sm text-muted-foreground italic py-4 text-center">Sin datos históricos de pagos</p>,
                                                },
                                            },
                                            {
                                                id: 'kpi-cards',
                                                content: hubData.summary ? {
                                                    type: 'custom',
                                                    render: (
                                                        <MetricStrip label="Resumen de deuda de tarjetas" className="mt-4">
                                                            <Metric label="Deuda Total" value={formatMoney(parseFloat(hubData.summary.total_debt))} lead={CreditCard} />
                                                            <Metric label="No Facturado" value={formatMoney(parseFloat(hubData.summary.total_unbilled))} lead={Receipt} />
                                                            {hubData.summary.total_past_due ? (
                                                                <Metric label="Vencido" value={formatMoney(parseFloat(hubData.summary.total_past_due))} lead={TrendingUp} tone="destructive" />
                                                            ) : null}
                                                            <Metric label="Estados Abiertos" value={String(hubData.summary.open_statements)} context={`${hubData.summary.overdue_statements} vencidos`} lead={Gauge} tone="warning" />
                                                        </MetricStrip>
                                                    ),
                                                } : {
                                                    type: 'custom',
                                                    render: <p className="text-sm text-muted-foreground italic py-4 text-center">Sin KPIs disponibles</p>,
                                                },
                                            },
                                        ],
                                    },
                                ],
                            },
                            {
                                value: 'costos',
                                label: 'Costos',
                                icon: Receipt,
                                columns: [
                                    {
                                        id: 'col-costs-timeline',
                                        weight: 1,
                                        sections: [
                                            {
                                                id: 'costs-bar',
                                                content: hubData.financialCosts.length > 0 ? {
                                                    type: 'chart-card',
                                                    config: {
                                                        title: 'Costos Financieros por Período',
                                                        subtitle: period,
                                                        chart: {
                                                            type: 'bar-chart',
                                                            preset: 'card',
                                                            data: hubData.financialCosts.map(c => ({
                                                                period: c.period,
                                                                intereses: parseFloat(c.interest),
                                                                comisiones: parseFloat(c.fees),
                                                            })),
                                                            keys: ['intereses', 'comisiones'],
                                                            indexBy: 'period',
                                                            valueFormat: '$,.0f',
                                                        },
                                                    },
                                                } : {
                                                    type: 'custom',
                                                    render: <p className="text-sm text-muted-foreground italic py-4 text-center">Sin costos financieros</p>,
                                                },
                                            },
                                        ],
                                    },
                                    {
                                        id: 'col-effective-cost',
                                        weight: 1,
                                        sections: [
                                            {
                                                id: 'effective-cost-bar',
                                                content: hubData.purchaseGroupData.length > 0 ? {
                                                    type: 'chart-card',
                                                    config: {
                                                        title: 'Costo Efectivo por Compra',
                                                        subtitle: period,
                                                        chart: {
                                                            type: 'bar-chart',
                                                            preset: 'card',
                                                            data: hubData.purchaseGroupData.slice(0, 12).map(g => ({
                                                                group: g.display_id,
                                                                costPct: g.effective_cost_pct ?? 0,
                                                            })),
                                                            keys: ['costPct'],
                                                            indexBy: 'group',
                                                            axisLeftLegend: '%',
                                                        },
                                                    },
                                                } : {
                                                    type: 'custom',
                                                    render: <p className="text-sm text-muted-foreground italic py-4 text-center">Sin datos de compras</p>,
                                                },
                                            },
                                        ],
                                    },
                                ],
                            },
                            {
                                value: 'compras',
                                label: 'Compras',
                                icon: ShoppingCart,
                                columns: [
                                    {
                                        id: 'col-purchase-breakdown',
                                        weight: 1,
                                        sections: [
                                            {
                                                id: 'purchase-pie',
                                                content: hubData.costBreakdownDonut.length > 0 ? {
                                                    type: 'chart-card',
                                                    config: {
                                                        title: 'Capital vs Intereses',
                                                        subtitle: period,
                                                        chart: {
                                                            type: 'pie-chart',
                                                            preset: 'card',
                                                            data: hubData.costBreakdownDonut,
                                                            valueFormat: 'currency',
                                                            enableLabels: true,
                                                            arcLabel: (d: { value: number }) => {
                                                                const total = hubData.costBreakdownDonut.reduce((s, item) => s + item.value, 0)
                                                                return total > 0 ? `${Math.round((d.value / total) * 100)}%` : ''
                                                            },
                                                        },
                                                    },
                                                } : {
                                                    type: 'custom',
                                                    render: <p className="text-sm text-muted-foreground italic py-4 text-center">Sin datos de compras</p>,
                                                },
                                            },
                                        ],
                                    },
                                    {
                                        id: 'col-top-purchases',
                                        weight: 1,
                                        sections: [
                                            {
                                                id: 'top-purchases-bar',
                                                content: hubData.purchaseGroupData.length > 0 ? {
                                                    type: 'chart-card',
                                                    config: {
                                                        title: 'Top Compras por Monto',
                                                        subtitle: period,
                                                        chart: {
                                                            type: 'bar-chart',
                                                            preset: 'card',
                                                            data: [...hubData.purchaseGroupData]
                                                                .sort((a, b) => parseFloat(b.total_amount) - parseFloat(a.total_amount))
                                                                .slice(0, 8)
                                                                .map(g => ({ compra: g.display_id, total: parseFloat(g.total_amount) })),
                                                            keys: ['total'],
                                                            indexBy: 'compra',
                                                            valueFormat: '$,.0f',
                                                        },
                                                    },
                                                } : {
                                                    type: 'custom',
                                                    render: <p className="text-sm text-muted-foreground italic py-4 text-center">Sin datos de compras</p>,
                                                },
                                            },
                                        ],
                                    },
                                ],
                            },
                            {
                                value: 'cupo',
                                label: 'Cupo',
                                icon: Gauge,
                                columns: [
                                    {
                                        id: 'col-utilization',
                                        weight: 2,
                                        sections: [
                                            {
                                                id: 'utilization-kpis',
                                                content: hubData.creditUtilization.length > 0 ? {
                                                    type: 'custom',
                                                    render: (
                                                        <div className="space-y-4">
                                                            {hubData.creditUtilization.map(cu => (
                                                                <div key={cu.card_account_id} className="space-y-3">
                                                                    <h4 className="text-xs text-muted-foreground font-semibold">{cu.card_name}</h4>
                                                                    <MetricStrip label="Uso de la tarjeta">
                                                                        <Metric label="Límite" value={formatMoney(parseFloat(cu.credit_limit ?? '0'))} />
                                                                        <Metric label="Deuda Actual" value={formatMoney(parseFloat(cu.current_debt))} tone="warning" />
                                                                        <Metric label="No Facturado" value={formatMoney(parseFloat(cu.total_unbilled))} />
                                                                        <Metric label="Disponible" value={formatMoney(parseFloat(cu.available_credit ?? '0'))} tone="success" />
                                                                    </MetricStrip>
                                                                    <div className="flex items-center gap-2">
                                                                        <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
                                                                            <div className="h-full rounded-full bg-warning transition-all" style={{ width: `${Math.min(cu.utilization_pct, 100)}%` }} />
                                                                        </div>
                                                                        <span className="text-xs font-bold text-muted-foreground">{formatPercent(cu.utilization_pct, 1)} usado</span>
                                                                    </div>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    ),
                                                } : {
                                                    type: 'custom',
                                                    render: <p className="text-sm text-muted-foreground italic py-4 text-center">Sin datos de cupo</p>,
                                                },
                                            },
                                        ],
                                    },
                                    {
                                        id: 'col-debt-summary',
                                        weight: 1,
                                        sections: [
                                            {
                                                id: 'debt-kpis',
                                                content: hubData.summary ? {
                                                    type: 'custom',
                                                    render: (
                                                        <div className="space-y-3">
                                                            <h4 className="text-xs text-muted-foreground mb-2 font-semibold">Deuda Consolidada</h4>
                                                            <Metric label="Deuda Total" value={formatMoney(parseFloat(hubData.summary.total_debt))} />
                                                            <Metric label="Total Facturado" value={formatMoney(parseFloat(hubData.summary.total_billed ?? '0'))} />
                                                            <Metric label="Total Vencido" value={formatMoney(parseFloat(hubData.summary.total_past_due))} tone="destructive" />
                                                        </div>
                                                    ),
                                                } : {
                                                    type: 'custom',
                                                    render: <p className="text-sm text-muted-foreground italic py-4 text-center">Sin datos de deuda</p>,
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

            <PayStatementModal
                statement={payStatement}
                open={payStatement !== null}
                onOpenChange={(open) => { if (!open) setPayStatement(null) }}
            />
        </div>
    )
}

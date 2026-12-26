"use client"

import React, { useState, useMemo } from "react"
import { MoveHorizontal } from "lucide-react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useGlobalModals } from "@/components/providers"

import { usePartners, netEquityPercentages } from "@/features/contacts"
import { useOnOpen } from "../hooks"
import { AnalyticsPanelContent, ToolbarCreateButton } from "@/components/shared"
import { Collection, useCollectionAnalytics, useCollectionQuery, useCollectionViewMode, useEntityCollection } from "@/components/entity-view"
import { usePartnerAnalyticsData } from "../hooks/usePartnerAnalyticsData"
import { usePartnerEvolutionData } from "../hooks/usePartnerEvolutionData"
import type { Granularity } from "@/lib/analytics-helpers"
import { partnerEntity, partnerViews } from "../entity-view/partner.entity"
import { buildPartnerAnalyticsScreen } from "./partnerAnalyticsScreen"
import { usePartnerActions } from "./PartnerActionModal"

interface PartnersClientViewProps {
    createAction?: React.ReactNode
}

export function PartnersClientView({
    createAction
}: PartnersClientViewProps) {
    const query = useCollectionQuery(partnerEntity, { sorting: "client" })
    const { search, params } = query
    const { filterFn } = search
    const { partners = [], isLoading, isFetching, refetch, error } = usePartners()
    const { view, onViewChange } = useCollectionViewMode("contacts.partner")
    const analyticsUi = useCollectionAnalytics("composicion")
    const [granularity, setGranularity] = useState<Granularity>("month")

    const router = useRouter()
    const pathname = usePathname()
    const searchParams = useSearchParams()
    const { openEntity } = useGlobalModals()
    const clearModalParams = React.useCallback(() => {
        const params = new URLSearchParams(searchParams.toString())
        if (!params.has('modal') && !params.has('contact')) return
        params.delete('modal')
        params.delete('contact')
        const query = params.toString()
        router.replace(query ? `?${query}` : pathname, { scroll: false })
    }, [searchParams, router, pathname])
    const { run, host } = usePartnerActions({ onClose: clearModalParams })

    useOnOpen(searchParams.get("modal") === "new", () => run({ type: "add-partner", contactId: Number(searchParams.get("contact")) || undefined }))

    const analyticsData = usePartnerAnalyticsData(partners, granularity)
    const evolutionData = usePartnerEvolutionData(24, granularity)
    const analyticsScreen = useMemo(
        () => buildPartnerAnalyticsScreen(analyticsData, evolutionData, { activeTab: analyticsUi.tab, onTabChange: analyticsUi.onTabChange, granularity, onGranularityChange: setGranularity }),
        [analyticsData, evolutionData, analyticsUi.tab, analyticsUi.onTabChange, granularity],
    )

    const filteredPartners = useMemo(() => {
        let result = filterFn(partners)
        if (params.has_pending_capital) {
            result = result.filter(p => parseFloat(p.partner_pending_capital) > 0)
        }
        if (params.has_earnings) {
            result = result.filter(p => parseFloat(p.partner_earnings_balance) > 0)
        }
        if (params.has_dividends) {
            result = result.filter(p => parseFloat(p.partner_dividends_payable_balance) > 0)
        }
        if (params.has_withdrawals) {
            result = result.filter(p => parseFloat(p.partner_provisional_withdrawals_balance) > 0)
        }
        return result
    }, [partners, filterFn, params])

    const equityPctById = useMemo(() => netEquityPercentages(partners), [partners])

    const partnersWithPct = useMemo(() =>
        filteredPartners.map(p => ({
            ...p,
            partner_equity_percentage: equityPctById[p.id] ?? "0",
        })),
    [filteredPartners, equityPctById])

    const hasPartners = partners.length > 0

    const collection = useEntityCollection(
        partnerEntity,
        // The core already favors cached rows over a failed background refetch (ADR-0087 — rows
        // win over `error` whenever rows.length > 0). This gate only covers the narrower case the
        // core can't see on its own: a client filter (search.filterFn + the 4 toggle filters) that
        // empties the *filtered* rows while the *unfiltered* list still has data — without it, that
        // combination would read as "error" instead of "no results for this filter".
        { rows: partnersWithPct, isLoading, isRefetching: isFetching, error: partners.length === 0 ? error : null, refetch, isFiltered: search.isFiltered },
        { pagination: { mode: "client", pageSize: 20 }, sorting: query.sorting },
    )

    return (
        <div className="flex-1 min-h-0 flex flex-col">
            <Collection.Root
                analytics={analyticsUi}
                query={query}
                collection={collection}
                view={view}
                onViewChange={onViewChange}
                onOpen={(partner) => openEntity("contacts.partner", partner.id, partner)}
            >
                <Collection.Toolbar action={createAction}>
                    {hasPartners && (
                        <ToolbarCreateButton variant="outline" icon={MoveHorizontal} label="Transferencia" onClick={() => run({ type: "transfer" })} />
                    )}
                </Collection.Toolbar>
                <Collection.View
                    table={partnerViews.table}
                    card={partnerViews.card}
                    emptyTitle="Aún no hay socios"
                    onResetFilters={search.clearAll}
                />
                {/* Shares of the company: always over every partner, whatever the list shows. */}
                <Collection.Analytics filtered={false}>
                    <AnalyticsPanelContent {...analyticsScreen} />
                </Collection.Analytics>
            </Collection.Root>


            {host}
        </div>
    )
}

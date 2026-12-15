"use client"

import { useMemo } from "react"
import { Collection, useCollectionQuery, useEntityCollection } from "@/components/entity-view"
import { distributionPartnerEntity, distributionLineToRow, partnerProfitViews, toDistributionSearchRow, type DistributionPartnerSearchRow } from "../entity-view/distributionPartner.entity"
import { useOptionalGlobalModalActions } from "@/components/providers/GlobalModalProvider"
import { useProfitDistributions } from "../hooks"

/**
 * Distribuciones de utilidades en las que participa el socio, con su reparto (neto, destino y lo ya pagado);
 * el ejercicio abre la distribución. La comparten el perfil del usuario socio y la ficha del socio.
 */
export function PartnerDistributionsPanel({ partnerId }: { partnerId: number }) {
    const { distributions, isLoading, error, refetch } = useProfitDistributions()
    // Own URL keys (`dst_…`): the tab lives in the partner drawer, over the partners list.
    const query = useCollectionQuery(distributionPartnerEntity, { sorting: "client", urlPrefix: "dst_" })
    const { search } = query
    const openEntity = useOptionalGlobalModalActions()?.openEntity
    const rows = useMemo<DistributionPartnerSearchRow[]>(() => distributions.flatMap(d =>
        (d.lines ?? []).filter(l => l.partner === partnerId).map(l => toDistributionSearchRow(distributionLineToRow(l, d))),
    ), [distributions, partnerId])
    const filtered = useMemo(() => search.filterFn(rows), [search, rows])
    const collection = useEntityCollection(
        distributionPartnerEntity,
        { rows: filtered, isLoading, error: !!error, refetch, isFiltered: search.isFiltered },
        { pagination: { mode: "client", pageSize: 10 } },
    )
    return (
        <Collection.Root
            collection={collection}
            query={query}
            onOpen={openEntity ? (row) => { if (row.resolution) openEntity("contacts.profitdistributionresolution", row.resolution.id) } : undefined}
        >
            <Collection.Toolbar />
            <Collection.View
                table={partnerProfitViews.table}
                pager="pages"
                emptyTitle="Sin utilidades"
                emptyDescription="Este socio no participa en ninguna resolución de distribución de utilidades."
                onResetFilters={() => void search.clearAll()}
            />
        </Collection.Root>
    )
}

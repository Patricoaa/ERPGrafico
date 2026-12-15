"use client"

import { useMemo } from "react"
import { Collection, useCollectionQuery, useEntityCollection } from "@/components/entity-view"
import { usePartnerStatement } from "../hooks"
import { isListedMovement, partnerMovementEntity, partnerMovementViews } from "../entity-view/partnerMovement.entity"

/**
 * Movimientos de capital de un socio, del más reciente al más antiguo, con barra de comandos en el navegador y
 * paginación; claves de URL propias (`mov_…`). La comparten el perfil del usuario socio y la ficha del socio.
 */
export function PartnerMovementsTable({ partnerId }: { partnerId: number }) {
    const statement = usePartnerStatement(partnerId)
    const rows = useMemo(() => (statement.data?.transactions ?? [])
        .filter(tx => isListedMovement(tx.transaction_type))
        .sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at)), [statement.data])
    const query = useCollectionQuery(partnerMovementEntity, { sorting: "client", urlPrefix: "mov_" })
    const { search, groupBy } = query
    const filtered = useMemo(() => search.filterFn(rows), [search, rows])
    const collection = useEntityCollection(
        partnerMovementEntity,
        { rows: filtered, isLoading: statement.isLoading, error: statement.isError, refetch: () => void statement.refetch(), isFiltered: search.isFiltered },
        { pagination: groupBy ? { mode: "none" } : { mode: "client", pageSize: 10 }, groupBy, sorting: query.sorting },
    )
    return (
        <Collection.Root collection={collection} query={query}>
            <Collection.Toolbar />
            <Collection.View
                table={partnerMovementViews.table}
                pager="pages"
                emptyTitle="Sin movimientos"
                emptyDescription="Este socio no tiene movimientos registrados."
                onResetFilters={() => void search.clearAll()}
            />
        </Collection.Root>
    )
}

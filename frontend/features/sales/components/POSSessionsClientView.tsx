"use client"
import { useState, lazy, Suspense } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useAuth } from "@/contexts/AuthContext"

import { useActiveEntityId, useGlobalModals } from "@/components/providers"

import { Collection, useCollectionQuery, useCollectionViewMode, useEntityCollection } from "@/components/entity-view"
import { posSessionEntity, posSessionViews } from "../entity-view/posSession.entity"
import { posSessionActions, type POSSessionActionsCtx } from "@/features/sales/posSessionActions"
import type { POSSession as POSSessionModal } from "@/features/pos"

export interface POSSession {
    id: number
    /** Modo de caja de este dispositivo en la sesión (SINGLE | MULTI). */
    my_mode: 'SINGLE' | 'MULTI'
    /** Id del usuario que abrió la sesión de POS. */
    user: number
    id_display: string
    user_name: string
    treasury_account: number | null
    treasury_account_name: string | null
    opened_at: string
    closed_at: string | null
    status: 'OPEN' | 'CLOSED' | 'CLOSING'
    status_display: string
    current_cash?: number
    expected_cash: number
    terminal_name?: string
    opening_balance: number
    total_cash_sales: number
    total_card_sales: number
    total_transfer_sales: number
    total_credit_sales: number
    total_check_sales: number
    total_other_cash_inflow: number
    total_other_cash_outflow: number
}

interface POSSessionsClientViewProps {
    hideHeader?: boolean
}

import { usePOSSessions, POS_SESSIONS_QUERY_KEY } from "@/hooks/usePOSSessions"
import { useDocumentDownload } from "@/features/documents"

// Carga bajo demanda: evita un import en ejecución contra el orden de features (ADR-0180).
const GatedSessionCloseModal = lazy(() =>
    import("@/features/pos").then((m) => ({ default: m.GatedSessionCloseModal })),
)


export const POSSessionsClientView = ({}: POSSessionsClientViewProps) => {
    const query = useCollectionQuery(posSessionEntity, { sorting: "client" })
    const { sessions, isLoading, isError, refetch } = usePOSSessions(query.params)
    const { groupBy } = query
    const { view, onViewChange } = useCollectionViewMode("pos.session", "table")
    const collection = useEntityCollection(
        posSessionEntity,
        { rows: sessions, isLoading, error: isError, refetch, isFiltered: query.search.isFiltered },
        // Groups span the whole list, not one page.
        { pagination: groupBy ? { mode: "none" } : { mode: "client", pageSize: 10 }, sorting: query.sorting, groupBy },
    )

    // La ficha de la sesión (resumen + informe X/Z + relaciones) es la única superficie de la sesión.
    const { openEntity } = useGlobalModals()
    const activeSessionId = useActiveEntityId("treasury.possession")
    const openSession = (id: number, data?: POSSession) => openEntity("treasury.possession", id, data)

    const [selectedSession, setSelectedSession] = useState<POSSession | null>(null)
    const [closeDialogOpen, setCloseDialogOpen] = useState(false)
    const queryClient = useQueryClient()

    const handleCloseSuccess = () => {
        void queryClient.invalidateQueries({ queryKey: POS_SESSIONS_QUERY_KEY })
        void queryClient.invalidateQueries({ queryKey: ['pos-session', selectedSession?.id] })
        // Al cerrar se muestra su informe Z en la ficha.
        if (selectedSession && activeSessionId !== selectedSession.id) openSession(selectedSession.id)
        refetch()
    }

    const { user: authUser } = useAuth()

    const downloadDocument = useDocumentDownload()

    const actionsCtx: POSSessionActionsCtx = {
        // #233: solo quien abrió la sesión de POS o un superusuario puede cerrarla.
        canClose: (session) => !!authUser && (authUser.is_superuser || authUser.id === Number(session.user)),
        onOpen: (session) => openSession(session.id, session),
        // X o Z según el estado de la sesión (lo decide el backend, ADR-0169)
        onDownloadReport: (session) => downloadDocument({ label: "treasury.possession", id: session.id }),
        onCloseRegister: (session) => {
            setSelectedSession(session)
            setCloseDialogOpen(true)
        },
    }

    return (
        <div className="flex-1 min-h-0 flex flex-col">
            <Collection.Root
                collection={collection}
                view={view}
                onViewChange={onViewChange}
                onOpen={(session) => openSession(session.id, session)}
                actions={posSessionActions.forCollection(actionsCtx)}
                query={query}
            >
                <Collection.Toolbar />
                <Collection.View
                    table={posSessionViews.table}
                    card={posSessionViews.card}
                    emptyTitle="Aún no hay sesiones POS"
                    emptyDescription="Las sesiones del punto de venta aparecerán aquí al iniciar sesión."
                    onResetFilters={query.search.clearAll}
                />
            </Collection.Root>

            {selectedSession && <Suspense fallback={null}><GatedSessionCloseModal open={closeDialogOpen} onOpenChange={setCloseDialogOpen} session={selectedSession as unknown as POSSessionModal} onSuccess={handleCloseSuccess} /></Suspense>}
        </div>
    )
}

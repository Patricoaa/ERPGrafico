"use client"

import { EntityPanelTab } from "@/components/providers"

import type React from "react";
import { lazy, Suspense } from "react"
import { Collection, useCollectionQuery, useCollectionViewMode, useEntityCollection, useServerPage } from "@/components/entity-view"
import { contactActions } from "@/features/contacts/contactActions"
import { useContacts } from "../hooks/useContacts"
import { useRecordActions } from "@/features/_shared"
import { useContactRecordActions } from "../hooks/useContactRecordActions"
import type { ContactFilters } from "@/features/contacts/types"
import { useCreatePanelRoute } from "@/hooks/useCreatePanelRoute"
import { contactEntity, contactViews } from "../entity-view/contact.entity"

// Lazy load heavy components
const ContactDrawer = lazy(() => import("./ContactDrawer"))


const DEFAULT_PAGE = { pageIndex: 0, pageSize: 50 }
/** Rows loaded while grouping (the server maximum); the list says when the group is partial. */
const GROUPED_ROWS = 200

interface ContactsClientViewProps {
    isNewModalOpen?: boolean
    createAction?: React.ReactNode
}

export function ContactsClientView({ isNewModalOpen = false, createAction }: ContactsClientViewProps) {
    const query = useCollectionQuery(contactEntity, { sorting: "client" })
    const { search, groupBy } = query
    const [pageState, setPageState] = useServerPage([query.params, groupBy], DEFAULT_PAGE)
    // Grouping needs several rows at once: it takes the first GROUPED_ROWS and warns that it is partial.
    const { contacts, total, isLoading, isRefetching, isError, refetch } = useContacts({
        filters: query.params as ContactFilters,
        pageIndex: groupBy ? 0 : pageState.pageIndex,
        pageSize: groupBy ? GROUPED_ROWS : pageState.pageSize,
    })
    // Esta pestaña de página queda solo para crear: `resolved: false` ignora `?selected`.
    const panel = useCreatePanelRoute({ external: { open: isNewModalOpen } })

    // Same definition, confirmation and permission as the drawer's ⋮ (ADR-0171).
    const recordActions = useContactRecordActions()
    const rowActions = useRecordActions(contactActions, recordActions.ctx, "contacts.contact")

    const { view, onViewChange } = useCollectionViewMode("contacts.contact", "table")
    const collection = useEntityCollection(
        contactEntity,
        { rows: contacts, rowCount: total, isLoading, isRefetching, error: isError, refetch, isFiltered: search.isFiltered },
        // The server pages through every contact (pagination-contract); sorting orders the loaded page.
        { pagination: groupBy ? { mode: "none" } : { mode: "server", state: pageState, onChange: setPageState }, groupBy, sorting: query.sorting },
    )

    return (
        <div className="flex-1 min-h-0 flex flex-col">
            <Collection.Root
                collection={collection}
                query={query}
                view={view}
                onViewChange={onViewChange}
                actions={rowActions.forCollection}
            >
                <Collection.Toolbar action={createAction} />
                <Collection.View
                    table={contactViews.table}
                    card={contactViews.card}
                    emptyTitle="Aún no hay contactos"
                    emptyDescription="Crea tu primer cliente o proveedor para empezar a operar."
                    emptyAction={createAction}
                    onResetFilters={search.clearAll}
                />
            </Collection.Root>

            <Suspense fallback={null}>
                <EntityPanelTab label="contacts.contact" {...panel.tab}>
                    {(open) => (
                        <ContactDrawer
                            open={open}
                            onOpenChange={(open) => { if (!open) panel.close() }}
                            onSuccess={() => {
                                panel.close()
                                // Automatic invalidation handles refetch
                            }}
                        />
                    )}
                </EntityPanelTab>
            </Suspense>

            {recordActions.dialogs}
        </div>
    )
}

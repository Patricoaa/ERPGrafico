"use client"

import { EntityPanelTab } from "@/components/providers"

import type React from "react";
import { lazy, Suspense } from "react"
import { Collection, useCollectionQuery, useCollectionViewMode, useEntityCollection } from "@/components/entity-view"
import { contactActions } from "@/features/contacts/contactActions"
import { useContacts } from "../hooks/useContacts"
import { type Contact } from "../types"
import { useRecordActions } from "@/features/_shared"
import { useContactRecordActions } from "../hooks/useContactRecordActions"
import { LoadingFallback } from "@/components/shared"
import type { ContactFilters } from "@/features/contacts/types"
import { useCreatePanelRoute } from "@/hooks/useCreatePanelRoute"
import { contactEntity, contactViews } from "../entity-view/contact.entity"

// Lazy load heavy components
const ContactDrawer = lazy(() => import("./ContactDrawer"))


interface ContactsClientViewProps {
    isNewModalOpen?: boolean
    createAction?: React.ReactNode
    initialContacts?: Contact[]
}

export function ContactsClientView({ isNewModalOpen = false, createAction, initialContacts }: ContactsClientViewProps) {
    const query = useCollectionQuery(contactEntity, { sorting: "client" })
    const { search, groupBy } = query
    const { contacts, isLoading, isRefetching, isError, refetch } = useContacts({
        filters: query.params as ContactFilters,
        initialData: initialContacts,
   })
    // Esta pestaña de página queda solo para crear: `resolved: false` ignora `?selected`.
    const panel = useCreatePanelRoute({ external: { open: isNewModalOpen } })

    // Same definition, confirmation and permission as the drawer's ⋮ (ADR-0171).
    const recordActions = useContactRecordActions()
    const rowActions = useRecordActions(contactActions, recordActions.ctx, "contacts.contact")

    const { view, onViewChange } = useCollectionViewMode("contacts.contact")
    const collection = useEntityCollection(
        contactEntity,
        { rows: contacts, isLoading, isRefetching, error: isError, refetch, isFiltered: search.isFiltered },
        // Groups span the whole list, not one page.
        { pagination: groupBy ? { mode: "none" } : { mode: "client", pageSize: 20 }, groupBy, sorting: query.sorting },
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

            <Suspense fallback={<LoadingFallback />}>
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

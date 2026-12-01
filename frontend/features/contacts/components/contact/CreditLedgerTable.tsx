"use client"

import { EmptyState, SkeletonShell } from "@/components/shared"
import { Collection, useEntityCollection } from "@/components/entity-view"
import { contactCreditDocumentEntity, contactCreditDocumentViews, type ContactCreditDocument } from "../../entity-view/contactCreditDocument.entity"

export function CreditLedgerTable({ data, loading }: { data: ContactCreditDocument[], loading: boolean }) {
    const LEDGER_SKELETON: ContactCreditDocument[] = Array.from({ length: 5 }, (_, i) => ({
        id: i + 1,
        display_id: "————————————",
        number: "————————————",
        date: "",
        balance: 0,
    }))

    const rows = loading ? LEDGER_SKELETON : data
    const collection = useEntityCollection(contactCreditDocumentEntity, { rows }, { pagination: { mode: "none" } })

    if (!loading && !data.length) {
        return (
            <div className="p-6">
                <EmptyState
                    context="finance"
                    title="Sin documentos pendientes"
                    description="No hay documentos con deuda pendiente para este contacto."
                />
            </div>
        )
    }

    return (
        <div className="flex h-full flex-col p-6">
            <SkeletonShell isLoading={loading} ariaLabel="Cargando libro de cuenta">
                <Collection.Root collection={collection} label="Documentos de crédito">
                    <Collection.View stickyHeader={false} table={contactCreditDocumentViews.table} emptyTitle="Sin documentos" emptyDescription="No hay documentos pendientes." />
                </Collection.Root>
            </SkeletonShell>
        </div>
    )
}

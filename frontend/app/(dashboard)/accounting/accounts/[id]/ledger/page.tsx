"use client"

import { useState } from "react"
import { format } from "date-fns"
import { useParams, useRouter } from "next/navigation"
import { SkeletonShell } from '@/components/shared'
import { Collection, useEntityCollection } from "@/components/entity-view"
import { Button } from "@/components/ui/button"
import { useServerDate } from "@/hooks/useServerDate"
import { ArrowLeft } from "lucide-react"
import { JournalEntryDrawer, useLedger, useJournalEntry, ledgerMovementEntity, ledgerMovementPageViews } from "@/features/accounting"
import type { JournalEntryInitialData } from "@/types/forms"
import type { LedgerMovement } from "@/features/accounting"

export default function AccountLedgerPage() {
    const params = useParams()
    const router = useRouter()
    const accountId = params.id as string

    // El libro necesita un rango: sin fechas la consulta queda apagada y la página decía «Cuenta no encontrada».
    // Por defecto, el año en curso hasta hoy (con la fecha del servidor).
    const { serverDate } = useServerDate()
    const startStr = serverDate ? `${serverDate.getFullYear()}-01-01` : ""
    const endStr = serverDate ? format(serverDate, "yyyy-MM-dd") : ""
    const { data: ledger, isLoading: ledgerLoading } = useLedger(Number(accountId), startStr, endStr)
    // Mientras no hay fecha del servidor la consulta espera: sigue siendo «cargando», no «no encontrada».
    const isLoading = ledgerLoading || !serverDate
    const [selectedEntryId, setSelectedEntryId] = useState<number | null>(null)
    const { data: selectedEntryData } = useJournalEntry(selectedEntryId ?? undefined)

    const account = ledger?.account ?? null
    const movements = (ledger?.movements ?? []) as LedgerMovement[]

    const collection = useEntityCollection(
        ledgerMovementEntity,
        { rows: movements, isLoading },
        { pagination: { mode: "none" } },
    )

    if (!account && !isLoading) {
        return <div>Cuenta no encontrada</div>
    }

    return (
        <div className="h-full flex flex-col">
            <div className="flex items-center gap-4 shrink-0">
                <Button variant="ghost" size="icon" onClick={() => router.back()}>
                    <ArrowLeft className="h-4 w-4" />
                </Button>
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">Libro Mayor</h1>
                    <SkeletonShell isLoading={isLoading} ariaLabel="Cargando cuenta">
                        <p className="text-muted-foreground">
                            {account ? `${account.code} - ${account.name}` : "0.0.00.00 - Nombre de la cuenta"}
                        </p>
                        <p className="text-sm text-muted-foreground">Movimientos del 1 de enero de {serverDate?.getFullYear()} a hoy</p>
                    </SkeletonShell>
                </div>
            </div>

            <div className="flex-1 min-h-0">
                <Collection.Root
                    collection={collection}
                    onOpen={(mov: LedgerMovement) => setSelectedEntryId(mov.entry_id)}
                >
                    <Collection.View
                        table={ledgerMovementPageViews.table}
                        emptyTitle="Sin movimientos"
                        emptyDescription="Esta cuenta no tiene movimientos contables."
                    />
                </Collection.Root>
            </div>

            <JournalEntryDrawer
                open={selectedEntryId !== null}
                onOpenChange={(open) => { if (!open) setSelectedEntryId(null) }}
                initialData={selectedEntryData as unknown as JournalEntryInitialData}
                onSuccess={() => { setSelectedEntryId(null) }}
            />
        </div>
    )
}

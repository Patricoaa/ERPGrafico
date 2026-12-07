"use client"

import React, {useState, useEffect, useMemo} from "react"
import { useRouter, usePathname, useSearchParams } from "next/navigation"
import { useServerDate } from "@/hooks/useServerDate"
import { Book } from "lucide-react"
import { EntityDrawer } from "@/features/_shared"
import { IconButton, PeriodPicker } from '@/components/shared'
import { DocumentPreviewModal, useDocumentOutput } from '@/features/documents'
import { datesOf, periodOf, presetsOf, REPORT_PERIOD_PRESETS } from '@/lib/date-presets'
import { Collection, useCollectionQuery, useEntityCollection } from "@/components/entity-view"

import { JournalEntryDrawer } from "@/features/accounting/components/JournalEntryDrawer"

import { format } from "date-fns"
import { useLedger } from "@/features/accounting/hooks/useLedger"
import { LedgerSummaryPanel } from "@/features/accounting/components/LedgerSummaryPanel"

import type { LedgerData } from "@/features/accounting/types"
import { ledgerMovementActions, type LedgerMovementActionsCtx } from './ledgerMovementActions'
import { ledgerMovementEntity, ledgerMovementDrawerViews } from "../entity-view/ledgerMovement.entity"

const LEDGER_PERIOD_PRESETS = presetsOf(REPORT_PERIOD_PRESETS)

/**
 * Libro Mayor. The Debe/Haber/Saldo summary uses MetricStrip (ADR-0149)
 * with dedicated cue icons for Debe, Haber, and Saldo Final (see LedgerSummaryPanel).
 */
interface LedgerDrawerProps {
    accountId: number
    accountName: string
    accountCode: string
    trigger?: React.ReactNode
    noTrigger?: boolean
    open?: boolean
    onOpenChange?: (open: boolean) => void
}

export function LedgerDrawer({ accountId, accountName, accountCode, trigger, noTrigger, open: openProp, onOpenChange }: LedgerDrawerProps) {
    const { serverDate } = useServerDate()
    const router = useRouter()
    const pathname = usePathname()
    const searchParams = useSearchParams()

    const ledgerAccountParam = searchParams.get("ledger_account")
    const openUrl = ledgerAccountParam === String(accountId)
    const open = openProp !== undefined ? openProp : openUrl

    const setOpen = (newOpen: boolean) => {
        if (onOpenChange) {
            onOpenChange(newOpen)
        } else {
            const params = new URLSearchParams(searchParams.toString())
            if (newOpen) {
                params.set("ledger_account", String(accountId))
            } else {
                params.delete("ledger_account")
            }
            router.push(`${pathname}?${params.toString()}`, { scroll: false })
        }
    }


    const [dateRange, setDateRange] = useState<{ from: Date; to: Date } | undefined>(undefined)

    useEffect(() => {
        if (serverDate && !dateRange) {
            requestAnimationFrame(() => {
                setDateRange({
                    from: new Date(serverDate.getFullYear(), serverDate.getMonth(), 1),
                    to: serverDate
                })
            })
        }
    }, [serverDate, dateRange])

    const startStr = dateRange ? format(dateRange.from, 'yyyy-MM-dd') : ''
    const endStr = dateRange ? format(dateRange.to, 'yyyy-MM-dd') : ''

    // Fetch ledger data
    const { data, isLoading, error } = useLedger(accountId, startStr, endStr)

    const record = useMemo(() => ({ id: accountId }), [accountId])
    const identityOptions = useMemo(() => ({
        overrideTitle: "Libro Mayor",
        overrideSubtitle: accountCode && accountName ? `${accountCode} — ${accountName}` : accountName || accountCode || undefined,
    }), [accountCode, accountName])
    // ADR-0169: libro mayor en PDF con el mismo rango que se ve en pantalla
    const outputRef = useMemo(
        () => (open && startStr && endStr ? { label: 'accounting.account', id: accountId, params: { start_date: startStr, end_date: endStr } } : null),
        [open, accountId, startStr, endStr],
    )
    const output = useDocumentOutput(outputRef)

    return (
        <>
            {!noTrigger && (trigger ? (
                React.isValidElement(trigger) ? (
                    React.cloneElement(trigger as React.ReactElement<{ onClick?: (e: React.MouseEvent) => void }>, {
                        onClick: (e: React.MouseEvent) => {
                            e.stopPropagation();
                            setOpen(true);
                            const triggerProps = (trigger as React.ReactElement<{ onClick?: (e: React.MouseEvent) => void }>).props
                            if (triggerProps.onClick) {
                                triggerProps.onClick(e);
                            }
                        }
                    })
                ) : (
                    <div onClick={(e) => { e.stopPropagation(); setOpen(true); }} className="inline-block cursor-pointer">
                        {trigger}
                    </div>
                )
            ) : (
                <IconButton
                    title="Ver Libro Mayor"
                    className="h-control-sm w-8 p-0"
                    onClick={() => setOpen(true)}
                >
                    <Book className="h-4 w-4 text-primary" />
                </IconButton>
            ))}
            <EntityDrawer
                archetype="ledger"
                label="accounting.account"
                record={record}
                identityOptions={identityOptions}
                open={open}
                onOpenChange={setOpen}
                boundary="embedded"
                showOverlay
                isLoading={(isLoading || !dateRange) && !data}
                error={error}
                output={outputRef && data ? { onPreview: output.preview, onDownload: output.download, onPrint: output.print } : undefined}
            >
                {open && dateRange && (
                    <LedgerContent
                        dateRange={dateRange}
                        setDateRange={setDateRange}
                        data={data}
                    />
                )}
            </EntityDrawer>
            {outputRef && <DocumentPreviewModal {...output.previewState} title={`Libro mayor ${accountCode ?? ""}`.trim()} />}
        </>
    )
}

function LedgerContent({
    dateRange,
    setDateRange,
    data,
}: {
    dateRange: { from: Date; to: Date };
    setDateRange: (range: { from: Date; to: Date } | undefined) => void;
    data: LedgerData | undefined;
}) {
    // Own URL keys (`ledger_…`): the drawer opens over another list and must not touch its search.
    const query = useCollectionQuery(ledgerMovementEntity, { sorting: "client", urlPrefix: "ledger_" })
    const { search } = query

    const [viewingEntry, setViewingEntry] = useState<{ id: number | string } | null>(null)

    const openEntry = (id: number | string) => {
        setViewingEntry({ id })
    }

    const closeEntry = () => {
        setViewingEntry(null)
    }

    const ledgerMovementActionsCtx: LedgerMovementActionsCtx = {
        onViewEntry: (entryId) => openEntry(entryId),
    }

    const { filterFn } = search
    const filteredMovements = useMemo(
        () => filterFn(data?.movements ?? []),
        [filterFn, data?.movements],
    )

    const collection = useEntityCollection(
        ledgerMovementEntity,
        { rows: filteredMovements, isFiltered: search.isFiltered },
        { pagination: { mode: "none" } },
    )

    return (
        <div className="flex-1 flex flex-col h-full min-h-0 overflow-hidden gap-4 p-6">
            <LedgerSummaryPanel
                openingBalance={data?.opening_balance}
                periodDebit={data?.period_debit}
                periodCredit={data?.period_credit}
                closingBalance={data?.closing_balance}
                fromDate={dateRange?.from}
                toDate={dateRange?.to}
            />

            {/* Table — fills remaining height */}
            <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
                <Collection.Root
                    collection={collection}
                    query={query}
                    actions={ledgerMovementActions.forCollection(ledgerMovementActionsCtx)}
                    onOpen={(mov) => openEntry(mov.entry_id)}
                >
                    <Collection.Toolbar>
                        <PeriodPicker
                            name="Período"
                            value={periodOf(dateRange)}
                            presets={LEDGER_PERIOD_PRESETS}
                            clearable={false}
                            onChange={(period) => period && setDateRange(datesOf(period))}
                        />
                    </Collection.Toolbar>
                    <Collection.View
                        table={ledgerMovementDrawerViews.table}
                        emptyTitle="Sin movimientos"
                        emptyDescription="No hay movimientos para el período seleccionado."
                    />
                </Collection.Root>
            </div>

            {viewingEntry && (
                <JournalEntryDrawer
                    journalEntryId={Number(viewingEntry.id)}
                    mode="view"
                    open={!!viewingEntry}
                    onOpenChange={(open) => !open && closeEntry()}
                    side="left"
                />
            )}
        </div>
    )
}


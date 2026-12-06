"use client"

import { formatCurrency } from "@/lib/money"
import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { useGlobalModalActions } from "@/components/providers/GlobalModalProvider"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
    Banknote, TrendingUp, TrendingDown,
    Info, AlertCircle, Activity
} from "lucide-react"
import { ActionConfirmModal, Metric, MetricStrip, SkeletonShell } from "@/components/shared"
import { statementLineUnmatchActions, type StatementLineUnmatchActionsCtx } from "@/features/treasury"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { useStatementQuery } from "../hooks/useReconciliationQueries"
import { useUnmatchMutation } from "../hooks/useReconciliationMutations"
import { Progress } from "@/components/ui/progress"
import { toast } from "sonner"
import { Collection, useCollectionQuery, useEntityCollection } from "@/components/entity-view"
import { statementLineEntity, statementLineViews } from "../entity-view/statementLine.entity"
import type { BankStatementLine, BankStatement } from "../types"
import { parseDateOnly } from '@/lib/utils'

interface StatementDetailPanelProps {
    statementId: number
    bankId?: number
    reconciliationBase?: string
    hideCreateAction?: boolean
    /** Solo muestra la tabla de líneas — sin resumen, progreso, metadatos ni segmentation */
    detailOnly?: boolean
    detailBasePath?: string
}

export function StatementDetailPanel({
    statementId,
    bankId,
    reconciliationBase,
    hideCreateAction = false,
    detailOnly = false,
    detailBasePath,
}: StatementDetailPanelProps) {
    const router = useRouter()
    const { openWorkbench } = useGlobalModalActions()
    const basePath = detailBasePath ?? reconciliationBase ?? (bankId ? `/treasury/bank-center/${bankId}/reconciliation` : `/treasury/reconciliation`)

    const [unmatchDialog, setUnmatchDialog] = useState<{ open: boolean; lineId: number | null }>({ open: false, lineId: null })
    const statementQuery = useStatementQuery(statementId)
    const statement = statementQuery.data as BankStatement | null
    const loading = statementQuery.isLoading
    const fetchStatement = statementQuery.refetch

    const { unmatch } = useUnmatchMutation(statementId, (statement as BankStatement | null)?.treasury_account ?? 0)

    // Own URL keys (`line_…`): the panel opens over the statements list.
    const linesQuery = useCollectionQuery(statementLineEntity, { sorting: "client", urlPrefix: "line_" })
    const { search, groupBy } = linesQuery
    const filteredLines = useMemo<BankStatementLine[]>(() => search.filterFn(statement?.lines ?? []), [search, statement?.lines])

    const statementLineUnmatchActionsCtx: StatementLineUnmatchActionsCtx = {
        onUnmatch: (lineId) => setUnmatchDialog({ open: true, lineId }),
        canUnmatch: (item) => {
            const line = item as { reconciliation_state?: string }
            const state = line.reconciliation_state || ""
            return ["MATCHED", "RECONCILED", "EXCLUDED"].includes(state) && statement?.state !== "CONFIRMED"
        },
    }

    const handleUnmatch = async () => {
        if (!unmatchDialog.lineId) return
        try {
            await unmatch(unmatchDialog.lineId)
            await fetchStatement()
        } catch {
            toast.error("Error al deshacer la reconciliación")
        } finally {
            setUnmatchDialog({ open: false, lineId: null })
        }
    }

    const linesCollection = useEntityCollection(
        statementLineEntity,
        { rows: filteredLines, isFiltered: search.isFiltered },
        { pagination: { mode: "none" }, groupBy, sorting: linesQuery.sorting },
    )

    if (!statement) {
        return (
            <div className="flex-1">
                <Card className="max-w-md mx-auto mt-12">
                    <CardHeader>
                        <CardTitle className="text-destructive flex items-center gap-2">
                            <AlertCircle className="h-5 w-5" />Error
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <p className="text-muted-foreground">No se pudo encontrar la cartola solicitada.</p>
                        <Button onClick={() => router.push(basePath)} className="mt-4 w-full">
                            Volver al listado
                        </Button>
                    </CardContent>
                </Card>
            </div>
        )
    }

    const statementLines = statement.lines ?? []
    const totalDebits = statementLines.reduce((acc, l) => acc + parseFloat(l.debit), 0)
    const totalCredits = statementLines.reduce((acc, l) => acc + parseFloat(l.credit), 0)
    const netMovement = totalCredits - totalDebits

    return (
        <SkeletonShell isLoading={loading} ariaLabel="Cargando cartola">
            <div className={detailOnly ? "" : "space-y-4"}>
                {!detailOnly && (
                    <>
                        {/* Summary */}
                        <MetricStrip label="Resumen de la cartola">
                            <Metric
                                label="Apertura"
                                lead={Banknote}
                                value={formatCurrency(statement.opening_balance)}
                                context={format(parseDateOnly(statement.statement_date.slice(0, 10)), "dd MMMM yyyy", { locale: es })}
                            />
                            <Metric
                                label="Cierre"
                                lead={TrendingUp}
                                value={formatCurrency(statement.closing_balance)}
                                delta={{
                                    text: formatCurrency(Math.abs(netMovement)),
                                    direction: netMovement >= 0 ? "up" : "down",
                                    tone: netMovement >= 0 ? "success" : "destructive",
                                }}
                                context={netMovement >= 0 ? "Excedente del período" : "Déficit del período"}
                            />
                            <Metric
                                label="Cargos (Sale)"
                                lead={TrendingDown}
                                value={formatCurrency(totalDebits)}
                                context={`${statementLines.filter((l) => parseFloat(l.debit) > 0).length} cargos detectados`}
                            />
                            <Metric
                                label="Abonos (Entra)"
                                lead={TrendingUp}
                                value={formatCurrency(totalCredits)}
                                context={`${statementLines.filter((l) => parseFloat(l.credit) > 0).length} abonos detectados`}
                            />
                        </MetricStrip>

                        {/* Progress */}
                        <div className="surface-panel p-4 shadow-card">
                            <div className="flex items-center justify-between mb-2">
                                <div className="flex items-center gap-2">
                                    <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Estado de la Conciliación</span>
                                    <Info className="h-3 w-3 text-muted-foreground" />
                                </div>
                                <span className="text-sm font-bold text-primary">{statement.reconciliation_progress}% completado</span>
                            </div>
                            <Progress value={statement.reconciliation_progress} className="h-2.5 bg-muted" />
                            <div className="mt-2 text-3xs text-muted-foreground flex justify-between">
                                <span>{statement.reconciled_lines} conciliadas · {statement.excluded_lines ?? 0} excluidas</span>
                                <span>{statement.total_lines - statement.reconciled_lines - (statement.excluded_lines ?? 0)} sin conciliar</span>
                            </div>
                        </div>
                    </>
                )}

                <Collection.Root
                    collection={linesCollection}
                    query={linesQuery}
                    actions={statementLineUnmatchActions.forCollection(statementLineUnmatchActionsCtx)}
                >
                    {!detailOnly && (
                        <Collection.Toolbar
                            action={
                                !hideCreateAction && statement.state !== "CONFIRMED" && statement.reconciliation_progress < 100 ? (
                                    <Button onClick={() => openWorkbench(statement.id, statement.display_id)}>
                                        <Activity className="mr-2 h-4 w-4" />
                                        Reconciliar
                                    </Button>
                                ) : undefined
                            }
                        />
                    )}
                    <Collection.View
                        table={statementLineViews.table}
                        emptyTitle="Sin líneas"
                        emptyDescription="Esta cartola no tiene líneas de movimiento."
                    />
                </Collection.Root>

                {!detailOnly && (
                    <div className="flex items-center justify-between px-2 pt-2">
                        <div className="flex gap-4">
                            <div className="flex items-center gap-1 text-3xs text-muted-foreground">
                                <span className="font-semibold uppercase">Importado:</span>
                                <span>{format(new Date(statement.imported_at), "dd/MM/yyyy HH:mm", { locale: es })}</span>
                            </div>
                            <div className="flex items-center gap-1 text-3xs text-muted-foreground">
                                <span className="font-semibold uppercase">Por:</span>
                                <span>{statement.imported_by_name}</span>
                            </div>
                        </div>
                        <div className="text-3xs text-muted-foreground/40 italic">Referencia del sistema: #{statement.id}</div>
                    </div>
                )}

                <ActionConfirmModal
                    open={unmatchDialog.open}
                    onOpenChange={(open) => !open && setUnmatchDialog((prev) => ({ ...prev, open: false }))}
                    onConfirm={handleUnmatch}
                    title="¿Deshacer reconciliación?"
                    description='Esta acción desvinculará la línea del pago y la devolverá al estado "No Reconciliado".'
                    variant="destructive"
                    confirmText="Confirmar"
                />
            </div>
        </SkeletonShell>
    )
}

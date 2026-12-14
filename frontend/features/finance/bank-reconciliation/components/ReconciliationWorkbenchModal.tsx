"use client"

import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { Activity, Brain, CheckCircle2, Download, Trash2, Wand2 } from "lucide-react"
import { toast } from "sonner"
import { useConfirmStatement } from "@/features/treasury"
import { ActionConfirmModal, BaseModal, DocumentActionsMenu, EmptyState, SkeletonShell, SubmitButton, type DocumentActionItem } from "@/components/shared"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useConfirmAction } from "@/hooks/useConfirmAction"
import { showApiError } from "@/lib/errors"
import { formatCurrency } from "@/lib/money"
import { cn, parseDateOnly } from "@/lib/utils"
import { useStatementQuery } from "../hooks/useReconciliationQueries"
import { reconciliationKeys } from "../hooks/queryKeys"
import { useDeleteStatementMutation, useDownloadStatementFile } from "../hooks/useReconciliationMutations"
import { canDeleteStatement, deleteBlockedReason } from "../lib/statementRules"
import type { BankStatement } from "../types"
import { ReconciliationPanel, type WorkbenchTool } from "./ReconciliationPanel"

interface ReconciliationWorkbenchModalProps {
    statementId: number
    /** Closing loses only the current selection: every match is already saved. */
    onClose: () => void
}

/**
 * Reconciliation workbench of a statement (`openWorkbench`), ADR-0219. The header holds the statement
 * (progress, auto-match and the secondary actions); `ReconciliationPanel` does the work.
 */
export function ReconciliationWorkbenchModal({ statementId, onClose }: ReconciliationWorkbenchModalProps) {
    const queryClient = useQueryClient()
    const statementQuery = useStatementQuery(statementId)
    const statement = statementQuery.data as BankStatement | undefined
    const confirmMutation = useConfirmStatement()
    const deleteMutation = useDeleteStatementMutation()
    const { mutate: downloadFile } = useDownloadStatementFile()
    const [deleteOpen, setDeleteOpen] = useState(false)
    const [tool, setTool] = useState<WorkbenchTool | null>(null)

    const confirmAction = useConfirmAction(async () => {
        try {
            await confirmMutation.mutateAsync(statementId)
            toast.success("Cartola confirmada exitosamente")
            await queryClient.invalidateQueries({ queryKey: reconciliationKeys.statements() })
            onClose()
        } catch (error: unknown) {
            showApiError(error, "Error al confirmar cartola")
        }
    })

    const handleDelete = async () => {
        try {
            await deleteMutation.mutateAsync(statementId)
            setDeleteOpen(false)
            onClose()
        } catch {
            // El hook de eliminación ya muestra el error.
        }
    }

    // Pendiente = sin conciliar o con match sin confirmar. Las excluidas ya están resueltas.
    // Mismo criterio que el backend (confirm) más MATCHED, que debe confirmarse antes.
    const pending = statement?.lines
        ? statement.lines.filter((line) => line.reconciliation_status === "UNRECONCILED" || line.reconciliation_status === "MATCHED").length
        : null
    const isDraft = statement?.state === "DRAFT"
    const canConfirm = isDraft && pending === 0
    const deniedDelete = statement && !canDeleteStatement(statement) ? deleteBlockedReason(statement) ?? "No se puede eliminar esta cartola." : null

    const menuActions: DocumentActionItem[] = statement ? [
        { id: "intelligence", label: "Inteligencia de conciliación", icon: Brain, onClick: () => setTool("intelligence") },
        {
            id: "download",
            label: "Descargar original",
            icon: Download,
            onClick: () => downloadFile({ statementId: statement.id, fileName: statement.file_name ?? statement.display_id }),
            disabled: !statement.has_file,
            disabledReason: statement.has_file ? undefined : "La cartola no tiene archivo original.",
        },
        {
            id: "delete",
            label: "Eliminar cartola",
            icon: Trash2,
            onClick: () => setDeleteOpen(true),
            disabled: !!deniedDelete,
            disabledReason: deniedDelete ?? undefined,
            destructive: true,
        },
    ] : []

    return (
        <>
            <BaseModal
                open
                onOpenChange={(open) => { if (!open) onClose() }}
                // A stray click outside must not drop the selection in progress.
                onInteractOutside={(event) => event.preventDefault()}
                size="2xl"
                className="h-[95vh] bg-card"
                hideScrollArea
                icon={Activity}
                title={statement ? `Mesa de conciliación · ${statement.display_id}` : "Mesa de conciliación"}
                description={statement && <StatementSubtitle statement={statement} />}
                headerActions={statement && (
                    <div className="flex items-center gap-3">
                        <StatementProgress statement={statement} />
                        <Button type="button" variant="outline" size="sm" className="gap-1.5" disabled={!isDraft} onClick={() => setTool("automatch")}>
                            <Wand2 className="h-3.5 w-3.5" />
                            Auto-match
                        </Button>
                        <DocumentActionsMenu primary={null} actions={menuActions} />
                    </div>
                )}
            >
                <SkeletonShell isLoading={statementQuery.isLoading} ariaLabel="Cargando mesa de conciliación">
                    {statement ? (
                        <ReconciliationPanel
                            statementId={statementId}
                            treasuryAccountId={statement.treasury_account}
                            tool={tool}
                            onToolClose={() => setTool(null)}
                            idleFooter={
                                <>
                                    <p className="text-xs text-muted-foreground">
                                        {!isDraft
                                            ? "Cartola confirmada"
                                            : canConfirm
                                                ? "Todas las líneas están conciliadas o excluidas"
                                                : pending === null ? "Cargando líneas…" : `Faltan ${pending} líneas por conciliar o excluir`}
                                    </p>
                                    {isDraft && (
                                        <SubmitButton
                                            onClick={() => confirmAction.requestConfirm()}
                                            loading={confirmAction.isConfirming}
                                            disabled={!canConfirm}
                                            icon={CheckCircle2}
                                            className="ml-auto bg-success hover:bg-success/90"
                                        >
                                            {confirmAction.isConfirming ? "Finalizando…" : "Confirmar cartola"}
                                        </SubmitButton>
                                    )}
                                </>
                            }
                        />
                    ) : (
                        <EmptyState context="generic" title="Cartola no disponible" description="No pudimos cargar la cartola. Cierra la mesa e inténtalo nuevamente." />
                    )}
                </SkeletonShell>
            </BaseModal>

            <ActionConfirmModal
                open={confirmAction.isOpen}
                onOpenChange={(open) => { if (!open) confirmAction.cancel() }}
                onConfirm={confirmAction.confirm}
                title="Confirmar Cartola"
                description="¿Está seguro de confirmar esta cartola? Esto validará todas las conciliaciones, actualizará los saldos de la cuenta y bloqueará la cartola para futuras modificaciones."
                confirmText="Confirmar"
            />

            <ActionConfirmModal
                open={deleteOpen}
                onOpenChange={(open) => { if (!open) setDeleteOpen(false) }}
                onConfirm={handleDelete}
                title={`Eliminar ${statement?.display_id ?? "cartola"}`}
                description="Se eliminará el borrador, sus líneas y el archivo original importado. No se puede deshacer."
                variant="destructive"
                confirmText="Eliminar"
            />
        </>
    )
}

/** Account and date of the statement; the balances show on demand. */
function StatementSubtitle({ statement }: { statement: BankStatement }) {
    const date = statement.statement_date
        ? format(parseDateOnly(statement.statement_date), "dd MMM yyyy", { locale: es })
        : "Sin fecha"
    return (
        <span>
            {statement.treasury_account_name} ·{" "}
            <Tooltip>
                <TooltipTrigger asChild>
                    <Button type="button" variant="link" className="h-auto p-0 text-xs text-muted-foreground underline decoration-dotted underline-offset-4">{date}, ver saldos</Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">
                    <span className="font-mono tabular-nums">
                        Saldo inicial {formatCurrency(Number(statement.opening_balance))} · Saldo final {formatCurrency(Number(statement.closing_balance))}
                    </span>
                </TooltipContent>
            </Tooltip>
        </span>
    )
}

function StatementProgress({ statement }: { statement: BankStatement }) {
    const progress = statement.reconciliation_progress ?? 0
    return (
        <div className="hidden w-52 flex-col gap-1.5 md:flex">
            <div className="flex items-baseline justify-between text-3xs">
                <span className="text-muted-foreground">
                    {statement.reconciled_lines} de {statement.total_lines - (statement.excluded_lines ?? 0)} líneas
                </span>
                <span className="font-mono font-semibold tabular-nums">{Math.round(progress)}%</span>
            </div>
            <div
                role="progressbar"
                aria-label="Avance de la conciliación"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progress)}
                className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
            >
                <div
                    className={cn("h-full rounded-full transition-[width] duration-300", progress >= 100 ? "bg-success" : "bg-primary")}
                    style={{ width: `${Math.min(progress, 100)}%` }}
                />
            </div>
        </div>
    )
}

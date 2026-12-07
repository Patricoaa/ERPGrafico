"use client"

import { useMemo, useState } from "react"
import { CheckCircle, FileText, XCircle } from "lucide-react"
import { ActionConfirmModal, Section, StatusBadge } from "@/components/shared"
import { Collection, formatDate, useEntityCollection } from "@/components/entity-view"
import { EntityDrawer, relationsTab } from "@/features/_shared"
import { useCardStatement, useStatementCharges, useCardStatementMutations } from "../hooks/useCardStatements"
import { PayStatementModal } from "./PayStatementModal"
import { mapToStatementChargeRows } from "./utils"
import { statementChargeEntity, statementChargeViews } from "../entity-view/statementCharge.entity"
import type { CreditCardStatement, StatementChargeRow } from "./types"

interface StatementDetailDrawerProps {
    statementId: number | null
    open: boolean
    onOpenChange: (open: boolean) => void
}

/**
 * Ficha de un estado de cuenta de tarjeta (`treasury.creditcardstatement`, arquetipo `record`):
 * datos del período y los cargos que lo componen. Pagar y anular son acciones de la ficha; anular
 * pide confirmación (ADR-0170).
 */
export function StatementDetailDrawer({ statementId, open, onOpenChange }: StatementDetailDrawerProps) {
    const { data: stmt, isLoading, isError } = useCardStatement(statementId)
    const { data: chargesResponse, isLoading: chargesLoading } = useStatementCharges(statementId)
    const { cancel, isCanceling } = useCardStatementMutations()
    const [payOpen, setPayOpen] = useState(false)
    const [cancelOpen, setCancelOpen] = useState(false)

    const mergedRows = useMemo(
        () => mapToStatementChargeRows(
            chargesResponse?.movements ?? [],
            chargesResponse?.installments ?? [],
            chargesResponse?.pending_charges ?? [],
        ),
        [chargesResponse],
    )

    if (!open || !statementId) return null

    const canAct = !!stmt && (stmt.status === "OPEN" || stmt.status === "OVERDUE")

    return (
        <>
            <EntityDrawer
                archetype="record"
                label="treasury.creditcardstatement"
                record={stmt ?? { id: statementId }}
                open={open}
                onOpenChange={onOpenChange}
                size="complex"
                isLoading={isLoading || (!stmt && !isError)}
                error={isError ? new Error("Revisa tu conexión e intenta nuevamente.") : undefined}
                identityOptions={{ overrideTitle: stmt ? `Estado de Cuenta ${stmt.display_id}` : "Estado de Cuenta" }}
                primaryAction={canAct ? { id: "pay", label: "Pagar", icon: CheckCircle, onClick: () => setPayOpen(true) } : undefined}
                actions={canAct ? [{ id: "cancel", label: "Anular", icon: XCircle, destructive: true, disabled: isCanceling, onClick: () => setCancelOpen(true) }] : []}
            >
                <EntityDrawer.Tabs
                    tabs={[
                        {
                            value: "detail",
                            label: "Detalle",
                            icon: FileText,
                            content: stmt ? <StatementBody stmt={stmt} rows={mergedRows} isLoading={chargesLoading} /> : null,
                        },
                        relationsTab("treasury.creditcardstatement", stmt?.id),
                    ]}
                />
            </EntityDrawer>

            <PayStatementModal statement={stmt ?? null} open={payOpen} onOpenChange={setPayOpen} />
            <ActionConfirmModal
                open={cancelOpen}
                onOpenChange={setCancelOpen}
                title="Anular estado de cuenta"
                description="Los cargos volverán a aparecer como no facturados."
                variant="destructive"
                confirmText="Anular"
                onConfirm={async () => {
                    if (!stmt) return
                    await cancel({ id: stmt.id, notes: "Anulado desde la UI" })
                    setCancelOpen(false)
                }}
            />
        </>
    )
}

function StatementBody({ stmt, rows, isLoading }: { stmt: CreditCardStatement; rows: StatementChargeRow[]; isLoading: boolean }) {
    const collection = useEntityCollection(statementChargeEntity, { rows, isLoading }, { pagination: { mode: "client" } })
    return (
        <div className="flex min-h-0 flex-1 flex-col gap-form-section">
            <Section title="Período">
                <Section.Row variant="stat" title="Período" value={`${String(stmt.period_month).padStart(2, "0")}/${stmt.period_year}`} plain />
                <Section.Row variant="stat" title="Cierre" value={formatDate(stmt.cut_off_date)} plain />
                <Section.Row variant="stat" title="Vencimiento" value={formatDate(stmt.due_date)} plain />
            </Section>
            <Section title="Pago">
                <Section.Row variant="stat" title="Estado" value={<StatusBadge status={stmt.status} variant="badge" />} />
                {stmt.paid_at && <Section.Row variant="stat" title="Pagado el" value={formatDate(stmt.paid_at)} plain />}
                {stmt.payment_account_name && <Section.Row variant="stat" title="Cuenta de pago" value={stmt.payment_account_name} plain />}
            </Section>
            {stmt.notes && <p className="rounded-md border p-3 text-sm text-muted-foreground">{stmt.notes}</p>}
            <div className="flex min-h-0 flex-1 flex-col">
                <Collection.Root collection={collection}>
                    <Collection.View
                        table={statementChargeViews.table}
                        emptyTitle="Sin cargos"
                        emptyDescription="No hay movimientos vinculados a este estado de cuenta."
                    />
                </Collection.Root>
            </div>
        </div>
    )
}

export default StatementDetailDrawer

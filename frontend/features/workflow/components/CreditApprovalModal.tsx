"use client"

import { useState } from "react"
import { CreditCard, User } from "lucide-react"
import {
    ActionConfirmModal, BaseModal, CancelButton, DangerButton, FormFooter, FormStack, MoneyDisplay, Section,
    StatusBadge, SubmitButton,
} from "@/components/shared"
import { Button } from "@/components/ui/button"
import { useAuth } from "@/contexts/AuthContext"
import type { Task } from "../api/workflowApi"
import { useCompleteTask, useRejectTask } from "../hooks/useWorkflowMutations"
import { canDecideTask, partialApprovalNote } from "../utils/taskDecision"

interface CreditApprovalModalProps {
    task: Task
    open: boolean
    onOpenChange: (open: boolean) => void
    onOpenCustomer: (customerId: number) => void
}

/**
 * Solicitud de crédito del POS. La venta todavía no existe, así que no hay documento donde decidir:
 * esta es su ficha, con los montos y las acciones de aprobar y rechazar (ADR-0262).
 */
export function CreditApprovalModal({ task, open, onOpenChange, onOpenCustomer }: CreditApprovalModalProps) {
    const { user } = useAuth()
    const { completeTask, isCompletingTask } = useCompleteTask()
    const { rejectTask, isRejectingTask } = useRejectTask()
    const [isRejectOpen, setIsRejectOpen] = useState(false)

    const data = task.data ?? {}
    const isOpenTask = task.status === "PENDING" || task.status === "IN_PROGRESS"
    const canDecide = canDecideTask(task, user)
    const isBusy = isCompletingTask || isRejectingTask
    const note = partialApprovalNote(task, user?.id)
    const responsible = task.assigned_group_name ?? task.assigned_to_data?.username ?? "el responsable asignado"

    const amounts = [
        { title: "Total de la venta", value: data.document_total },
        { title: "Línea de crédito disponible", value: data.explicit_credit },
        { title: "Crédito POS", value: data.pos_credit },
        { title: "Deuda actual", value: data.customer_debt },
    ].filter((row) => row.value !== undefined && row.value !== null)

    const approve = async () => {
        try {
            await completeTask({ id: task.id, notes: "Aprobado desde Bandeja" })
            onOpenChange(false)
        } catch {
            // El hook ya muestra el error.
        }
    }

    // Rechazar detiene el trabajo de otros: pide un motivo antes (P1-2). Si falla, el diálogo sigue abierto.
    const reject = async (reason?: string) => {
        await rejectTask({ id: task.id, notes: reason })
        onOpenChange(false)
    }

    return (
        <>
            <BaseModal
                size="md"
                open={open}
                onOpenChange={onOpenChange}
                icon={CreditCard}
                title="Solicitud de crédito"
                description={data.customer_name}
                footer={
                    <FormFooter
                        leftActions={canDecide ? (
                            <DangerButton onClick={() => setIsRejectOpen(true)} disabled={isBusy}>Rechazar…</DangerButton>
                        ) : undefined}
                        actions={
                            <>
                                <CancelButton onClick={() => onOpenChange(false)}>Cerrar</CancelButton>
                                {canDecide && (
                                    <SubmitButton type="button" onClick={approve} loading={isCompletingTask} disabled={isBusy}>
                                        Aprobar
                                    </SubmitButton>
                                )}
                            </>
                        }
                    />
                }
            >
                <FormStack>
                    <Section title="Crédito" icon={CreditCard} actions={<StatusBadge status={task.status} size="sm" />}>
                        {amounts.map(({ title, value }) => (
                            <Section.Row key={title} variant="stat" title={title} value={<MoneyDisplay showColor={false} amount={Number(value)} />} />
                        ))}
                        <Section.Row
                            variant="stat"
                            strong
                            title="Crédito solicitado"
                            value={<MoneyDisplay showColor={false} amount={Number(data.required_credit ?? 0)} />}
                        />
                    </Section>
                    {data.customer_id && (
                        <Button type="button" variant="outline" size="sm" className="self-start gap-1.5" onClick={() => onOpenCustomer(Number(data.customer_id))}>
                            <User className="h-3.5 w-3.5" aria-hidden />Ver ficha del cliente
                        </Button>
                    )}
                    {note && <p className="text-xs text-muted-foreground">{note}</p>}
                    {isOpenTask && !canDecide && !note && (
                        <p className="text-xs text-muted-foreground">Requiere validación por {responsible}.</p>
                    )}
                    {task.notes && <p className="text-xs text-muted-foreground">Nota: {task.notes}</p>}
                </FormStack>
            </BaseModal>
            <ActionConfirmModal
                open={isRejectOpen}
                onOpenChange={setIsRejectOpen}
                onConfirm={reject}
                title="Rechazar solicitud"
                description="Quien la pidió verá este motivo."
                confirmText="Rechazar"
                variant="destructive"
                requireReason
                reasonLabel="Motivo del rechazo"
                reasonPlaceholder="Indique por qué se rechaza…"
            />
        </>
    )
}

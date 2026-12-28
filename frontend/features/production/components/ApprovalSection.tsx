"use client"

import { AlertCircle, ClipboardCheck, RotateCcw } from "lucide-react"

import { type AttachmentValue, FormStack, LabeledCheckbox, Section, StatusBadge } from "@/components/shared"
import { Button } from "@/components/ui/button"
import { TaskEvidenceControl } from "@/features/workflow"

import type { WorkOrderTask } from "../types"
import { assignee, CONFIRMATION_LABELS } from "../lib/stageHistory"
import { isBlockedApproval } from "./WorkOrderWizardStore"

interface ApprovalSectionProps {
    pending: WorkOrderTask[]
    canComplete: (task: WorkOrderTask) => boolean
    taskNotes: Record<string | number, string>
    taskAttachments: Record<string | number, AttachmentValue[]>
    taskConfirmations: Record<string | number, Record<string, boolean>>
    onNoteChange: (taskId: string | number, note: string) => void
    onAttachmentsChange: (taskId: string | number, value: AttachmentValue[]) => void
    onConfirmationChange: (taskId: string | number, key: string, value: boolean) => void
    /** Stop the stage; the reason is asked afterwards. */
    onReject: (task: WorkOrderTask) => void
    /** Start a new cycle of a rejected or cancelled approval. */
    onRestart: () => void
}

/**
 * Aprobación de la etapa en curso: va al pie del contenido central, donde se completa antes de
 * avanzar con «Siguiente». Pide lo que fija la tarea (confirmaciones, comentario y evidencia).
 */
export function ApprovalSection({
    pending, canComplete, taskNotes, taskAttachments, taskConfirmations,
    onNoteChange, onAttachmentsChange, onConfirmationChange, onReject, onRestart,
}: ApprovalSectionProps) {
    const blocked = pending.some(isBlockedApproval)
    const who = assignee(pending[0])

    return (
        <section aria-label="Aprobación">
            <FormStack>
                <Section.Header
                    title="Aprobación"
                    icon={ClipboardCheck}
                    spaced
                    actions={
                        <div className="flex items-center gap-1.5">
                            <StatusBadge
                                status={blocked ? "REJECTED" : "PENDING"}
                                label={blocked ? "Detenida" : "Pendiente"}
                                size="sm"
                            />
                            {who && <span className="text-xs text-muted-foreground truncate max-w-[10rem]">{who}</span>}
                        </div>
                    }
                />
                <FormStack>
                    {pending.map((task) => (
                        <FormStack key={task.id}>
                            {isBlockedApproval(task) ? (
                                <>
                                    <p className="flex items-center gap-1.5 text-xs text-destructive">
                                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                                        {task.status === "REJECTED" ? "La aprobación fue rechazada." : "La aprobación quedó cancelada."}
                                    </p>
                                    <Button type="button" variant="outline" size="sm" className="self-start gap-1.5" onClick={onRestart}>
                                        <RotateCcw className="h-3.5 w-3.5" />Reiniciar aprobación
                                    </Button>
                                </>
                            ) : canComplete(task) ? (
                                <>
                                    {Object.keys(task.requirements ?? {}).filter((key) => key !== "evidence" && key !== "comment").map((key) => (
                                        <LabeledCheckbox
                                            key={key}
                                            label={CONFIRMATION_LABELS[key]?.label ?? key}
                                            description={CONFIRMATION_LABELS[key]?.description ?? (task.requirements?.[key] ?? "")}
                                            checked={!!taskConfirmations[task.id]?.[key]}
                                            onCheckedChange={(checked) => onConfirmationChange(task.id, key, checked)}
                                        />
                                    ))}
                                    <TaskEvidenceControl
                                        label={task.requirements?.evidence || task.requirements?.comment ? "Comentario y evidencia" : "Comentario y evidencia (opcional)"}
                                        required={!!(task.requirements?.evidence || task.requirements?.comment)}
                                        note={taskNotes[task.id] ?? ""}
                                        onNoteChange={(note) => onNoteChange(task.id, note)}
                                        value={taskAttachments[task.id] ?? []}
                                        onChange={(value) => onAttachmentsChange(task.id, value)}
                                        accept=".pdf,image/*"
                                    />
                                    <Button type="button" variant="outline" size="sm" className="self-start text-destructive" onClick={() => onReject(task)}>
                                        Rechazar…
                                    </Button>
                                </>
                            ) : (
                                <p className="flex items-center gap-1.5 text-xs text-destructive">
                                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                                    Requiere validación por {assignee(task) ?? "otro usuario"}.
                                </p>
                            )}
                        </FormStack>
                    ))}
                </FormStack>
            </FormStack>
        </section>
    )
}

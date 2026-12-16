"use client"

import { type Task, type TaskAttachment } from '@/features/workflow/api/workflowApi'

import {Cloud, CheckCircle2, Circle, User, Paperclip, MessageSquare, Download, AlertCircle, ChevronDown, ChevronUp} from "lucide-react"
import { cn } from "@/lib/utils"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { FormGrid, FormStack, Chip, NextcloudFileLink, fadeInClass, type AttachmentValue } from "@/components/shared"
import { TaskEvidenceControl } from "./TaskEvidenceControl"

interface TaskActionCardProps {
    task: Task
    canComplete?: boolean
    onNotesChange?: (val: string) => void
    onAttachmentsChange?: (value: AttachmentValue[]) => void
    /** Evidencia elegida (controlada por el padre): archivos del equipo y referencias de Nextcloud. */
    attachments?: readonly AttachmentValue[]
    notesValue?: string
}

export function TaskActionCard({
    task,
    canComplete = false,
    onNotesChange,
    onAttachmentsChange,
    attachments = [],
    notesValue = ""
}: TaskActionCardProps) {
    const isPending = task.status === 'PENDING' || task.status === 'IN_PROGRESS'
    const [isExpanded, setIsExpanded] = useState(false)

    return (
        <div className={cn(
            "p-3 border rounded-md flex flex-col transition-all gap-2",
            isPending ? "bg-warning/10 border-warning/20" : "bg-success/10 border-success/20 opacity-80"
        )}>
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <div className={cn(
                        "flex items-center justify-center rounded-full shrink-0",
                        isPending ? "text-warning-text" : "text-success-text bg-success/20 p-0.5"
                    )}>
                        {isPending ? <Circle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                    </div>
                    <div className="space-y-0.5">
                        <h4 className="text-sm font-medium flex items-center gap-2">
                            {task.title}
                            {!isPending && (
                                <Chip size="sm" intent="neutral">
                                    ✓ {task.completed_by_data?.username || 'Sistema'}
                                </Chip>
                            )}
                        </h4>
                        <p className="text-xs font-medium text-muted-foreground">{task.description}</p>
                    </div>
                </div>

                <div className="flex flex-col items-end gap-1 shrink-0">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                        <User className="h-3 w-3 text-primary/60" />
                        {task.assigned_to_data ? (
                            <span><span className="text-foreground">{task.assigned_to_data.username}</span></span>
                        ) : task.assigned_group_name ? (
                            <span><span className="text-foreground">{task.assigned_group_name}</span></span>
                        ) : (
                            <span>Sin asignar</span>
                        )}
                    </div>

                    {isPending && canComplete && (
                        <Button 
                            variant="ghost" 
                            size="sm" 
                            className="h-6 text-3xs px-2 text-muted-foreground hover:text-primary"
                            onClick={() => setIsExpanded(!isExpanded)}
                        >
                            {isExpanded ? "Ocultar detalles" : "Añadir Evidencia"}
                            {isExpanded ? <ChevronUp className="h-3 w-3 ml-1" /> : <ChevronDown className="h-3 w-3 ml-1" />}
                        </Button>
                    )}
                </div>
            </div>

            {/* Note & File display when completed */}
            {!isPending && (task.notes || (task.attachments_data && task.attachments_data.length > 0)) && (
                <div className="bg-success/5 p-2.5 rounded border border-success/10 mt-1 ml-7 space-y-2">
                    {task.notes && (
                        <div className="flex gap-2">
                            <MessageSquare className="h-3 w-3 text-success shrink-0 mt-0.5" />
                            <p className="text-xs italic text-foreground">{task.notes}</p>
                        </div>
                    )}
                    {task.attachments_data && task.attachments_data.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                            {task.attachments_data.map((att: TaskAttachment) => att.kind === 'NEXTCLOUD' && att.target && 'file_id' in att.target ? (
                                <span key={att.id} className="flex items-center gap-1.5 px-2 py-1 bg-background border border-success/20 rounded text-3xs">
                                    <Cloud className="h-3 w-3 text-success" />
                                    <NextcloudFileLink fileId={att.target.file_id} name={att.original_filename} />
                                </span>
                            ) : (
                                <a
                                    key={att.id}
                                    href={att.file}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center gap-1.5 px-2 py-1 bg-background border border-success/20 rounded text-3xs text-success-text hover:bg-success/10 transition-colors"
                                >
                                    <Paperclip className="h-3 w-3 text-success" />
                                    <span className="max-w-[150px] truncate font-medium">{att.original_filename}</span>
                                    <Download className="h-3 w-3 opacity-40 ml-0.5" />
                                </a>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* Action Area for Pending Tasks */}
            {isPending && isExpanded && (
                <div className="mt-2 ml-7">
                    {canComplete ? (
                        <div className={cn("bg-background p-3 rounded border border-warning/20", fadeInClass({ from: "top", distance: 1 }))}>
                            <FormGrid>
                                <FormGrid.Item span={2}>
                                    <FormStack>
                                        <TaskEvidenceControl
                                            label="Comentario y evidencia"
                                            placeholder="Agregar notas u observaciones técnicas..."
                                            rows={3}
                                            note={notesValue}
                                            onNoteChange={(note) => onNotesChange?.(note)}
                                            value={attachments}
                                            onChange={(value) => onAttachmentsChange?.(value)}
                                        />
                                        <p className="text-3xs text-warning-text/80 italic leading-tight">
                                            * Al avanzar a la siguiente etapa, esta validación se marcará como completada automáticamente.
                                        </p>
                                    </FormStack>
                                </FormGrid.Item>
                            </FormGrid>
                        </div>
                    ) : (
                        <div className="flex items-center gap-1.5 text-3xs bg-destructive/10 px-3 py-2 rounded text-destructive border border-destructive/20">
                            <AlertCircle className="h-3 w-3 shrink-0" />
                            Requiere validación por: {task.assigned_to_data?.username || task.assigned_group_name || "responsable asignado"}
                        </div>
                    )}
                </div>
            )}

            {/* Show permission warning even if not expanded if user can't complete */}
            {isPending && !canComplete && !isExpanded && (
                <Chip size="sm" intent="destructive" icon={AlertCircle} className="ml-7 mt-1 w-fit">
                    Requiere validación por: {task.assigned_to_data?.username || task.assigned_group_name || "responsable asignado"}
                </Chip>
            )}
        </div>
    )
}

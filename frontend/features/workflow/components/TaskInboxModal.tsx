"use client"

import { Inbox } from "lucide-react"
import { BaseModal } from "@/components/shared"
import { TaskInbox } from "@/features/workflow/components/TaskInbox"

interface TaskInboxModalProps {
    open: boolean
    onOpenChange: (open: boolean) => void
}

/** Bandeja de entrada como modal `md`, del mismo tamaño que el buscador universal (ADR-0162 Enmienda 5). */
export function TaskInboxModal({ open, onOpenChange }: TaskInboxModalProps) {
    return (
        <BaseModal
            open={open}
            onOpenChange={onOpenChange}
            title="Bandeja de Entrada"
            description="Tareas pendientes y recordatorios"
            icon={<Inbox className="size-5 text-muted-foreground/80" aria-hidden />}
            size="md"
            variant="raw"
            hideScrollArea
            headerClassName="border-b border-border"
            className="h-[80vh] max-h-[90vh] gap-0"
            contentClassName="overflow-hidden"
        >
            {open && <TaskInbox onClose={() => onOpenChange(false)} />}
        </BaseModal>
    )
}

"use client"

import { ExternalLink, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { EntityBadge } from "@/components/shared"
import { cn } from "@/lib/utils"
import type { InboxTarget } from "../api/workflowApi"

interface InboxCardProps {
    /** Verbo del nombre accesible: «Abrir tarea», «Abrir aprobación», «Marcar como leído»… */
    actionLabel: string
    title: string
    icon: LucideIcon
    /** Registro asociado: bajo el título van su código («OCS-4») y su referencia (el proveedor). */
    target?: InboxTarget | null
    /** Texto secundario (mensaje del aviso, aprobaciones parciales). */
    detail?: string | null
    createdAt?: string | null
    unread?: boolean
    /** Muestra el indicador de que la tarjeta abre algo. */
    navigable?: boolean
    onOpen: () => void
}

/**
 * Tarjeta única de la bandeja: tareas, aprobaciones y avisos comparten anatomía (ADR-0262).
 * Toda la tarjeta es el vínculo; no lleva acciones, la decisión se toma en lo que abre.
 */
export function InboxCard({
    actionLabel, title, icon: Icon, target, detail, createdAt, unread = false, navigable = true, onOpen,
}: InboxCardProps) {
    const code = target?.display_id
    return (
        <Button
            type="button"
            variant="ghost"
            onClick={onOpen}
            aria-label={[`${actionLabel}: ${title}`, code, target?.reference, detail, unread && "No leído"].filter(Boolean).join(" · ")}
            className={cn(
                "surface-item group h-auto min-h-0 w-full flex cursor-pointer items-stretch justify-start overflow-hidden rounded-sm p-0 text-left transition-colors hover:bg-accent/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                unread && "bg-primary/[0.03]",
            )}
        >
            <div className="flex w-12 shrink-0 items-center justify-center self-stretch border-r border-border/15 bg-muted/10">
                <Icon className={cn("h-5 w-5", unread ? "text-primary" : "text-muted-foreground")} aria-hidden />
            </div>
            <div className="flex min-w-0 flex-1 items-start justify-between gap-2 p-3">
                <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5">
                        <p className="truncate text-xs font-semibold leading-snug text-foreground">{title}</p>
                        {unread && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden />}
                    </div>
                    {target && code && (
                        <div className="flex min-w-0 items-center gap-1.5">
                            <EntityBadge label={target.label} data={target} link={false} showIcon={false} size="sm" className="shrink-0" />
                            {target.reference && (
                                <span className="truncate text-2xs font-medium text-foreground" title={target.reference}>{target.reference}</span>
                            )}
                        </div>
                    )}
                    {detail && (
                        <p className="line-clamp-2 whitespace-normal text-2xs font-normal text-muted-foreground">{detail}</p>
                    )}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1 text-muted-foreground transition-colors group-hover:text-foreground">
                    {navigable && <ExternalLink className="h-3.5 w-3.5" aria-hidden />}
                    {createdAt && <span className="text-2xs font-normal">{createdAt}</span>}
                </div>
            </div>
        </Button>
    )
}

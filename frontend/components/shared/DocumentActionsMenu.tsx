"use client"

import { Download, Eye, MoreVertical, Printer, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

/**
 * Menú único de acciones de la ficha documental (ADR-0083, component-document-sheet.md §4).
 * Botón de cabecera del Drawer con el mismo lenguaje que el de cierre (circular, ghost, tooltip)
 * y menú con el estilo de `DataCell.ActionMenu`. Orden: siguiente paso del ciclo, demás
 * acciones, imprimir y, separadas al final, las destructivas. Un punto indica que hay un
 * siguiente paso pendiente. Solo presentación: el consumidor resuelve disponibilidad y permisos.
 */
export interface DocumentActionItem {
    id: string
    label: string
    icon?: LucideIcon
    onClick: () => void
    disabled?: boolean
    /** Motivo visible bajo la acción cuando `disabled`. */
    disabledReason?: string
    /** Anular, cancelar…: siempre al final, separadas. */
    destructive?: boolean
}

/** Salida del documento en PDF (ADR-0169 §7): la ficha conecta aquí `useDocumentOutput`. */
export interface DocumentOutputActions {
    onPreview: () => void
    onDownload: () => void
    onPrint: () => void
}

export interface DocumentActionsMenuProps {
    /** Siguiente paso del ciclo; se destaca primero. */
    primary?: DocumentActionItem | null
    actions?: DocumentActionItem[]
    /** Vista previa · Descargar PDF · Imprimir. Reemplaza a `onPrint`. */
    output?: DocumentOutputActions
    /** @deprecated Impresión del navegador (80mm); se retira al migrar cada documento a `output` (ADR-0169). */
    onPrint?: () => void
    label?: string
}

export function DocumentActionsMenu({ primary, actions = [], output, onPrint, label = "Acciones" }: DocumentActionsMenuProps) {
    const regular = actions.filter((a) => !a.destructive && a.id !== primary?.id)
    const destructive = actions.filter((a) => a.destructive)
    const outputItems: DocumentActionItem[] = output
        ? [
            { id: "preview", label: "Vista previa", icon: Eye, onClick: output.onPreview },
            { id: "download", label: "Descargar PDF", icon: Download, onClick: output.onDownload },
            { id: "print", label: "Imprimir", icon: Printer, onClick: output.onPrint },
        ]
        : onPrint ? [{ id: "print", label: "Imprimir", icon: Printer, onClick: onPrint }] : []
    if (!primary && regular.length === 0 && destructive.length === 0 && outputItems.length === 0) return null

    const groups = [
        primary ? [<DropdownMenuLabel key="next" className="text-3xs font-bold uppercase tracking-widest text-muted-foreground">Siguiente paso</DropdownMenuLabel>, <Item key={primary.id} action={primary} emphasis />] : [],
        regular.map((action) => <Item key={action.id} action={action} />),
        outputItems.map((action) => <Item key={action.id} action={action} />),
        destructive.map((action) => <Item key={action.id} action={action} />),
    ].filter((group) => group.length > 0)

    return (
        <TooltipProvider delayDuration={400}>
            <Tooltip>
                <DropdownMenu>
                    <TooltipTrigger asChild>
                        <DropdownMenuTrigger asChild>
                            <Button
                                variant="ghost"
                                size="icon"
                                aria-label={label}
                                className="relative h-control-sm w-8 rounded-full text-muted-foreground transition-all duration-200 hover:bg-muted hover:text-foreground active:scale-95 data-[state=open]:bg-muted data-[state=open]:text-foreground"
                            >
                                <MoreVertical className="h-4 w-4" />
                                {primary && (
                                    <span aria-hidden className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-primary" />
                                )}
                            </Button>
                        </DropdownMenuTrigger>
                    </TooltipTrigger>
                    <DropdownMenuContent align="end" className="rounded-lg border-sidebar-border min-w-60">
                        {groups.map((group, index) => (
                            <div key={index}>
                                {index > 0 && <DropdownMenuSeparator />}
                                {group}
                            </div>
                        ))}
                    </DropdownMenuContent>
                </DropdownMenu>
                <TooltipContent side="bottom" className="text-xs font-semibold uppercase tracking-looser px-2 py-1 shadow-floating rounded-sm">
                    {primary ? `${label} · ${primary.label}` : label}
                </TooltipContent>
            </Tooltip>
        </TooltipProvider>
    )
}

function Item({ action, emphasis = false }: { action: DocumentActionItem; emphasis?: boolean }) {
    const Icon = action.icon
    return (
        <DropdownMenuItem
            onClick={action.onClick}
            disabled={action.disabled}
            variant={action.destructive ? "destructive" : "default"}
            className={cn(
                "text-xs font-semibold uppercase tracking-widest rounded-sm cursor-pointer items-start",
                emphasis && "text-primary focus:text-primary",
            )}
        >
            {Icon && <Icon className="mt-0.5 h-3.5 w-3.5" />}
            <span className="flex flex-col gap-0.5">
                <span>{action.label}</span>
                {action.disabled && action.disabledReason && (
                    <span className="text-3xs font-medium normal-case tracking-normal text-muted-foreground">{action.disabledReason}</span>
                )}
            </span>
        </DropdownMenuItem>
    )
}

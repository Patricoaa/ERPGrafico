"use client"

import { usePathname } from "next/navigation"
import { Calculator, Inbox, Search, Settings, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { useHeader } from "@/components/providers/HeaderProvider"
import { cn } from "@/lib/utils"

interface WorkspaceToolsProps {
    onSearchOpen: () => void
    onCalculatorOpen: () => void
    onInboxOpen: () => void
    pendingTasksCount: number
}

interface ToolButtonProps {
    label: string
    icon: LucideIcon
    onClick: () => void
    badge?: number
    padded?: boolean
}

function ToolButton({ label, icon: Icon, onClick, badge, padded = false }: ToolButtonProps) {
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={label}
                    onClick={onClick}
                    className={cn(
                        "relative text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                        padded ? "h-control-md w-10 px-2" : "size-control-md",
                    )}
                >
                    <Icon className="size-4" aria-hidden />
                    {badge !== undefined && badge > 0 && (
                        <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-4xs font-medium text-destructive-foreground">
                            {badge > 99 ? "99+" : badge}
                        </span>
                    )}
                </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="text-xs">{label}</TooltipContent>
        </Tooltip>
    )
}

/**
 * Cuatro herramientas de apoyo al final de la barra de pestañas: Buscar, Calculadora,
 * Bandeja y la configuración del módulo activo. Las cuatro abren modales (ADR-0162 Enmienda 5).
 */
export function WorkspaceTools({ onSearchOpen, onCalculatorOpen, onInboxOpen, pendingTasksCount }: WorkspaceToolsProps) {
    const pathname = usePathname()
    const { moduleSettings } = useHeader()
    const currentModuleId = pathname.split("/").filter(Boolean)[0] || "dashboard"
    const settings = moduleSettings?.moduleId === currentModuleId ? moduleSettings.settings : null

    return (
        <TooltipProvider delayDuration={0}>
            <div
                role="toolbar"
                aria-label="Herramientas"
                aria-orientation="horizontal"
                className={cn("flex shrink-0 items-center gap-0.5 self-center ml-1")}
            >
                <ToolButton label="Buscar (Ctrl K)" icon={Search} onClick={onSearchOpen} />
                <ToolButton label="Calculadora de Costos" icon={Calculator} onClick={onCalculatorOpen} padded />
                <ToolButton label="Bandeja de entrada" icon={Inbox} badge={pendingTasksCount} onClick={onInboxOpen} padded />
                {settings && (
                    <>
                        <span className="mx-0.5 h-5 w-px bg-border/60" aria-hidden />
                        <ToolButton label={settings.label} icon={Settings} onClick={settings.open} />
                    </>
                )}
            </div>
        </TooltipProvider>
    )
}

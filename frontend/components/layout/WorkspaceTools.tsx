"use client"

import { usePathname } from "next/navigation"
import { BarChart3, Calculator, Inbox, Search, Settings, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { useAnalyticsAction, useHeader } from "@/components/providers/HeaderProvider"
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
    /** Solo para botones que abren un diálogo: refleja si está abierto. */
    expanded?: boolean
}

function ToolButton({ label, icon: Icon, onClick, badge, padded = false, expanded }: ToolButtonProps) {
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={label}
                    aria-haspopup={expanded === undefined ? undefined : "dialog"}
                    aria-expanded={expanded}
                    onClick={onClick}
                    className={cn(
                        "relative text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                        padded ? "h-control-md w-10 px-2" : "size-control-md",
                    )}
                >
                    <Icon className="size-4" aria-hidden />
                    {badge !== undefined && badge > 0 && (
                        <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-2xs font-medium leading-none text-destructive-foreground">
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
 * Herramientas de apoyo al final de la barra de pestañas: Buscar, Calculadora, Bandeja, la
 * configuración del módulo activo (ADR-0162 Enmienda 5) y la analítica de la colección en
 * pantalla (ADR-0158 Enmienda 1). Todas abren modales.
 */
export function WorkspaceTools({ onSearchOpen, onCalculatorOpen, onInboxOpen, pendingTasksCount }: WorkspaceToolsProps) {
    const pathname = usePathname()
    const { moduleSettings } = useHeader()
    const analytics = useAnalyticsAction()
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
                <ToolButton label={"Buscar (Ctrl\u00a0K)"} icon={Search} onClick={onSearchOpen} />
                <ToolButton label="Calculadora de Costos" icon={Calculator} onClick={onCalculatorOpen} padded />
                <ToolButton label="Bandeja de entrada" icon={Inbox} badge={pendingTasksCount} onClick={onInboxOpen} padded />
                {(settings || analytics) && <span className="mx-0.5 h-5 w-px bg-border/60" aria-hidden />}
                {settings && <ToolButton label={settings.label} icon={Settings} onClick={settings.open} />}
                {analytics && (
                    <ToolButton label="Analítica" icon={BarChart3} onClick={analytics.onOpen} expanded={analytics.open} />
                )}
            </div>
        </TooltipProvider>
    )
}

"use client"

import { Check, ChevronDown } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { WorkspaceTabView } from "@/components/providers/GlobalModalProvider"

/** "ANTALIS · CON-22": el nombre primero, que es lo que sobrevive al truncado. */
export const tabLabel = ({ name, title }: Pick<WorkspaceTabView, "name" | "title">) => (name ? `${name} · ${title}` : title)

interface WorkspaceTabMenuProps {
    pageTitle: string
    tabs: WorkspaceTabView[]
    onShowPage: () => void
    onActivate: (key: string) => void
    onClose: (keys: string[]) => void
    /** `count` acompaña a la tira cuando no cabe; `selector` la reemplaza en móvil. */
    variant: "count" | "selector"
}

/** Lista completa de pestañas abiertas (ADR-0233). */
export function WorkspaceTabMenu({ pageTitle, tabs, onShowPage, onActivate, onClose, variant }: WorkspaceTabMenuProps) {
    const active = tabs.find((tab) => tab.active)
    const others = tabs.filter((tab) => !tab.active).map((tab) => tab.key)
    const mark = (selected: boolean) => <Check className={selected ? "size-3.5 shrink-0" : "invisible size-3.5 shrink-0"} aria-hidden />

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    type="button"
                    variant="ghost"
                    aria-label={`Pestañas abiertas (${tabs.length + 1})`}
                    className={variant === "selector"
                        ? "h-control-md w-full min-w-0 justify-between gap-1.5 px-2 text-xs font-medium"
                        : "h-control-md gap-1 px-2 text-xs tabular-nums text-muted-foreground"}
                >
                    <span className="truncate">{variant === "selector" ? (active ? tabLabel(active) : pageTitle) : tabs.length}</span>
                    <ChevronDown className="size-3.5 shrink-0" aria-hidden />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72 max-w-[calc(100vw-1rem)]">
                <DropdownMenuItem onSelect={onShowPage} className="gap-2 text-xs">
                    {mark(!active)}
                    <span className="truncate">{pageTitle}</span>
                </DropdownMenuItem>
                {tabs.map((tab) => (
                    <DropdownMenuItem key={tab.key} onSelect={() => onActivate(tab.key)} className="gap-2 text-xs" title={tab.description}>
                        {mark(tab.active)}
                        <span className="truncate">{tabLabel(tab)}</span>
                    </DropdownMenuItem>
                ))}
                {tabs.length > 0 && (
                    <>
                        <DropdownMenuSeparator />
                        {active && (
                            <DropdownMenuItem onSelect={() => onClose([active.key])} className="text-xs">Cerrar la actual</DropdownMenuItem>
                        )}
                        {others.length > 0 && (
                            <DropdownMenuItem onSelect={() => onClose(others)} className="text-xs">
                                {active ? "Cerrar las demás" : "Cerrar todas"}
                            </DropdownMenuItem>
                        )}
                    </>
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    )
}

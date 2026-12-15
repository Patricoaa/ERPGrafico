"use client"

import { useCallback, useEffect, useRef, type KeyboardEvent, type ReactNode } from "react"
import Link from "next/link"
import { X, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { DynamicIcon } from "@/components/shared"
import { useGlobalModals } from "@/components/providers/GlobalModalProvider"
import { cn } from "@/lib/utils"

export interface WorkspacePage {
    title: string
    description?: string
    icon?: LucideIcon
    iconName?: string
    isLoading?: boolean
}

interface WorkspaceTabBarProps {
    /** Vista elegida en el riel; `null` mientras ninguna ha publicado su header. */
    page: WorkspacePage | null
    /** Migas profundas de la vista (tras el título). */
    breadcrumbs?: { label: string; href?: string }[]
    /** Estado, acciones y controles propios de la vista (a la derecha). */
    actions?: ReactNode
    /** Extremo izquierdo (botón de navegación en móvil). */
    leading?: ReactNode
    /** Herramientas de apoyo, al extremo derecho de la barra (ADR-0162 Enmienda 4). */
    tools?: ReactNode
}

const TAB_BASE = "group/tab relative flex h-9 min-w-12 items-center overflow-hidden text-xs transition-colors"
const TAB_ACTIVE = "text-card-foreground"
const TAB_IDLE = "cursor-pointer text-muted-foreground hover:text-foreground"
// 10 px de recorte sobre h-9 ≈ 15°; varios puntos redondean el vértice superior del chaflán.
const TAB_SURFACE = "pointer-events-none absolute inset-0 rounded-tr-md [clip-path:polygon(0_0,calc(100%_-_14px)_0,calc(100%_-_13px)_0.25px,calc(100%_-_12px)_0.75px,calc(100%_-_11px)_1.5px,calc(100%_-_10px)_2.25px,calc(100%_-_9.5px)_2.7px,calc(100%_-_9px)_3px,100%_100%,0_100%)]"
const TAB_SURFACE_ACTIVE = `${TAB_SURFACE} bg-card`
const TAB_SURFACE_IDLE = `${TAB_SURFACE} border-l border-t border-border/60 bg-muted/30`
const TAB_EDGE_IDLE = "pointer-events-none absolute right-[9px] top-[3px] h-[35px] w-px origin-top-left -rotate-[15deg] bg-border/60"
// Parte trasera que deja ver la inclinación: mismo fondo que la barra (bg-muted/30).
const TAB_BACK = "pointer-events-none absolute right-0 top-0 h-full w-[10px] bg-sidebar-surface [clip-path:polygon(0_0,100%_0,100%_100%)]"
const TAB_TRIGGER = "relative h-full min-w-0 flex-1 justify-start gap-1.5 rounded-none border-0 py-0 pl-2.5 pr-2 text-xs font-normal text-inherit hover:bg-transparent hover:text-inherit focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:ring-inset"

function TabSurface({ active }: { active: boolean }) {
    return (
        <>
            <span data-tab-surface aria-hidden className={active ? TAB_SURFACE_ACTIVE : TAB_SURFACE_IDLE} />
            <span data-tab-back aria-hidden className={TAB_BACK} />
            {!active && <span data-tab-edge aria-hidden className={TAB_EDGE_IDLE} />}
        </>
    )
}

/**
 * Barra de trabajo: primer panel del viewport (ADR-0101, sustituye a la topbar).
 * Una sola fila de pestañas con el mismo estilo: la de la página elegida en el riel (la lista) y las de
 * los documentos abiertos desde ella. No hay tope: las pestañas se comprimen y, al llegar a su ancho
 * mínimo, la fila se desplaza horizontalmente como en un navegador. Las herramientas son modales y no
 * ocupan pestaña. La pestaña de la página no se cierra.
 */
export function WorkspaceTabBar({ page, breadcrumbs, actions, leading, tools }: WorkspaceTabBarProps) {
    const { tabs, activateTab, closeTab, showPage } = useGlobalModals()
    const listRef = useRef<HTMLDivElement>(null)
    const pageActive = !tabs.some((tab) => tab.active)
    const activeKey = tabs.find((tab) => tab.active)?.key ?? "__page__"

    // Como en un navegador: al abrir/cambiar de pestaña, la activa entra en el area visible.
    useEffect(() => {
        listRef.current
            ?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
            ?.scrollIntoView?.({ block: "nearest", inline: "nearest" })
    }, [activeKey, tabs.length])

    // Flechas mueven el foco entre pestañas; Enter/Espacio activan (activar descarta el formulario actual).
    const onKeyDown = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
        const triggers = Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? [])
        const index = triggers.findIndex((el) => el === document.activeElement)
        if (index === -1) return
        const move = (target: number) => { event.preventDefault(); triggers[(target + triggers.length) % triggers.length]?.focus() }
        if (event.key === "ArrowRight") move(index + 1)
        else if (event.key === "ArrowLeft") move(index - 1)
        else if (event.key === "Home") move(0)
        else if (event.key === "End") move(triggers.length - 1)
        else if (event.key === "Delete") {
            event.preventDefault()
            const key = triggers[index].dataset.tabKey
            if (key) closeTab(key)
        }
    }, [closeTab])

    const PageIcon = page?.icon

    return (
        <div className="flex-none h-12 flex items-end gap-2 bg-sidebar-surface pr-6 z-30">
            {leading}

            {/* Título de la vista = único <h1> de la página (ADR-0079); la pestaña lo muestra. */}
            <h1 className="sr-only">{page?.title}</h1>

            <div
                ref={listRef}
                role="tablist"
                aria-label="Pestañas abiertas"
                onKeyDown={onKeyDown}
                className="flex min-w-0 flex-1 items-end gap-0.5 overflow-x-auto scrollbar-hide"
            >
                <div className={cn(TAB_BASE, "max-w-64", pageActive ? TAB_ACTIVE : TAB_IDLE)}>
                    <TabSurface active={pageActive} />
                    <Button
                        type="button"
                        variant="ghost"
                        role="tab"
                        aria-selected={pageActive}
                        tabIndex={pageActive ? 0 : -1}
                        title={page?.description || page?.title}
                        onClick={showPage}
                        className={cn(TAB_TRIGGER, "font-medium", !pageActive && "cursor-pointer")}
                    >
                        {page ? (
                            <>
                                {!page.isLoading && (PageIcon
                                    ? <PageIcon className="h-3.5 w-3.5 shrink-0" aria-hidden />
                                    : page.iconName ? <DynamicIcon name={page.iconName} className="h-3.5 w-3.5 shrink-0" /> : null)}
                                <span className="truncate">{page.title}</span>
                            </>
                        ) : (
                            <Skeleton className="h-3.5 w-24" aria-hidden />
                        )}
                    </Button>
                </div>

                {tabs.map((tab) => {
                    const Icon = tab.icon
                    return (
                        <div
                            key={tab.key}
                            onAuxClick={(event) => { if (event.button === 1) { event.preventDefault(); closeTab(tab.key) } }}
                            className={cn(TAB_BASE, "max-w-48", tab.active ? TAB_ACTIVE : TAB_IDLE)}
                        >
                            <TabSurface active={tab.active} />
                            <Button
                                type="button"
                                variant="ghost"
                                role="tab"
                                id={`workspace-tab-${tab.key}`}
                                data-tab-key={tab.key}
                                aria-selected={tab.active}
                                tabIndex={tab.active ? 0 : -1}
                                title={tab.description}
                                onClick={() => activateTab(tab.key)}
                                className={cn(TAB_TRIGGER, "pr-2", !tab.active && "cursor-pointer")}
                            >
                                {Icon && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />}
                                <span className="truncate">{tab.title}</span>
                            </Button>
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                tabIndex={-1}
                                aria-label={`Cerrar ${tab.title}`}
                                title="Cerrar pestaña"
                                onClick={() => closeTab(tab.key)}
                                className={cn(
                                    "relative z-10 mr-2 size-5 shrink-0 border-0 bg-transparent p-0 transition-opacity hover:!bg-transparent focus-visible:ring-2 focus-visible:ring-ring/30",
                                    tab.active ? "opacity-100" : "opacity-100 sm:opacity-0 sm:group-hover/tab:opacity-100 sm:focus-visible:opacity-100",
                                )}
                            >
                                <X className="h-3 w-3" aria-hidden />
                            </Button>
                        </div>
                    )
                })}
            </div>

            <div className="flex shrink-0 items-center gap-2 self-center">
                {breadcrumbs && breadcrumbs.length > 0 && (
                    <nav aria-label="Ruta de la vista" className="hidden md:flex items-center gap-1.5 text-xs font-medium">
                        {breadcrumbs.map((crumb, index) => (
                            <span key={index} className="flex items-center gap-1.5">
                                {index > 0 && <span className="text-border select-none" aria-hidden>/</span>}
                                {crumb.href ? (
                                    <Link href={crumb.href} className="text-muted-foreground transition-colors hover:text-foreground">{crumb.label}</Link>
                                ) : (
                                    <span className="text-foreground/90">{crumb.label}</span>
                                )}
                            </span>
                        ))}
                    </nav>
                )}
                {actions}
                {tools}
            </div>
        </div>
    )
}

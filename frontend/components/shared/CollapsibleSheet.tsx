"use client"

import { useEffect, useState, type CSSProperties, type ReactNode } from "react"
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet"
import { cn } from "@/lib/utils"
import { useGlobalModals } from "@/components/providers/GlobalModalProvider"
import { type LucideIcon } from "lucide-react"
import { fadeInClass } from "./fade-in-class"

interface CollapsibleSheetProps {
    children: ReactNode
    sheetId: string
    open: boolean
    onOpenChange: (open: boolean) => void
    tabLabel: string
    tabIcon: LucideIcon
    className?: string
    side?: "top" | "bottom" | "left" | "right"
    forceCollapse?: boolean
    /** Ancho en px, o una longitud CSS (p. ej. `calc(...)`); con longitud CSS no entra en la pila de empuje. */
    fullWidth?: number | string
    hideOverlay?: boolean
    pushOffset?: number
    size?: "sm" | "md" | "lg" | "xl" | "full"
    allowOverflow?: boolean
    variant?: "module" | "global"
    hideTab?: boolean
    priority?: number
    badge?: number
    /** Ocupa `100dvh` desde arriba en vez de abrir debajo de la barra de trabajo. */
    fullViewport?: boolean
    /** Scrim bloqueante: modal de Radix, clic fuera/Escape cierran, foco dentro. */
    blockingOverlay?: boolean
    /** Si es `false`, no entra en la pila de GlobalModalProvider (no empuja contenido). */
    registerInStack?: boolean
    /** Clase extra para el overlay; permite estilos scoped por panel. */
    overlayClassName?: string
}

/**
 * Un overlay bloqueante no se cierra por interactuar con el riel de herramientas (`[data-tool-rail]`):
 * el riel decide si alterna el panel o cambia de herramienta (spec riel 2026-11-27).
 */
function keepOpenOnToolRail(event: { target: EventTarget | null; preventDefault: () => void }) {
    if (event.target instanceof Element && event.target.closest("[data-tool-rail]")) event.preventDefault()
}

export function CollapsibleSheet({
    children,
    sheetId,
    open,
    onOpenChange,
    tabLabel,
    tabIcon: Icon,
    className,
    side = "right",
    forceCollapse = false,
    fullWidth = 500,
    hideOverlay = true,
    size,
    allowOverflow = false,
    variant = "module",
    hideTab,
    priority = 20,
    badge,
    fullViewport = false,
    blockingOverlay = false,
    registerInStack = true,
    overlayClassName
}: CollapsibleSheetProps) {
    const { registerSheet, unregisterSheet, getSheetOffset, isSheetCollapsed, getSheetIndex } = useGlobalModals()
    const [isMounted, setIsMounted] = useState(false)



    // Map named sizes to pixel widths
    const sizeMap: Record<string, number> = {
        sm: 442,
        md: 682,
        lg: 882,
        xl: 1082,
        full: typeof window !== 'undefined' ? window.innerWidth : 1600
    }
    
    // Prioritize size prop, fallback to fullWidth
    const calculatedWidth = size ? sizeMap[size] : fullWidth

    useEffect(() => {
        requestAnimationFrame(() => setIsMounted(true))
    }, [])

    useEffect(() => {
        if (open && registerInStack && typeof calculatedWidth === "number") {
            registerSheet(sheetId, calculatedWidth, priority, forceCollapse)
        } else {
            unregisterSheet(sheetId)
        }
        return () => unregisterSheet(sheetId)
    }, [open, registerInStack, sheetId, calculatedWidth, priority, forceCollapse, registerSheet, unregisterSheet])

    const isCollapsed = isSheetCollapsed(sheetId)
    const offset = getSheetOffset(sheetId)
    const stackIndex = getSheetIndex(sheetId)


    
    // PERF-07: DOM Pruning Engine
    // Detaches the subtree from CSS layout calculations without unmounting React instances immediately.
    const [isHidden, setIsHidden] = useState(!open && !isCollapsed)
    // Deferred unmount to let the 200ms CSS exit keyframe finish before Radix destroys the DOM Node
    const [shouldMount, setShouldMount] = useState(open || isCollapsed)

    useEffect(() => {
        let hideTimeout: NodeJS.Timeout
        let unmountTimeout: NodeJS.Timeout

        if (open || isCollapsed) {
            requestAnimationFrame(() => {
                setShouldMount(true)
                setIsHidden(false)
            })
        } else {
            // Give 240ms for slide-out (200ms keyframe + buffer) before removing from the
            // CSS tree and completely unmounting
            hideTimeout = setTimeout(() => {
                requestAnimationFrame(() => setIsHidden(true))
            }, 240)
            unmountTimeout = setTimeout(() => {
                requestAnimationFrame(() => setShouldMount(false))
            }, 260)
        }

        return () => {
            clearTimeout(hideTimeout)
            clearTimeout(unmountTimeout)
        }
    }, [isCollapsed, open])
    
    // Vertical stacking for tabs when multiple sheets are hidden
    // Spread them out from top to bottom (e.g. 15%, 33%, 51%)
    // Reduced spacing to allow for up to 5-6 tabs without overflowing
    const verticalOffset = stackIndex === -1 ? "50%" : `${15 + (stackIndex * 18)}%`

    // Prevention of initial flash on mount and full pruning
    if (!isMounted || !shouldMount) return null

    return (
        <Sheet
            open={open || isCollapsed}
            modal={blockingOverlay}
            onOpenChange={blockingOverlay ? (nextOpen) => { if (!nextOpen) onOpenChange(false) } : undefined}
        >
            <SheetContent
            side={side}
            data-sheet-id={sheetId}
            className={cn(
                "p-0 rounded-none! bg-card text-foreground",
                fullViewport
                    ? "top-0 bottom-0 h-[100dvh]"
                    : "top-[var(--header-height)] bottom-0 h-[calc(100dvh-var(--header-height))]",
                (!open || isCollapsed) ? "" : "translate-x-0",
                allowOverflow ? "overflow-visible" : "overflow-hidden",
                ((!open || isCollapsed) && !forceCollapse) ? "opacity-0 pointer-events-none" : "opacity-100",
                (isHidden && !forceCollapse) && "hidden",
                className
            )}
            hideOverlay={blockingOverlay ? false : hideOverlay}
            overlayClassName={overlayClassName}
            hideCloseButton={true}
            onPointerDownOutside={blockingOverlay ? keepOpenOnToolRail : (e) => e.preventDefault()}
            onFocusOutside={blockingOverlay ? keepOpenOnToolRail : (e) => e.preventDefault()}
            onInteractOutside={blockingOverlay ? keepOpenOnToolRail : (e) => e.preventDefault()}
            style={{
                left: side === "left" ? offset : undefined,
                // A pantalla completa, el panel derecho termina donde empieza el riel de herramientas
                right: side === "left" ? 'auto' : (fullViewport ? `calc(var(--tool-rail-width, 0px) + ${offset}px)` : offset),
                transform: (!open || isCollapsed)
                    ? (side === "left" ? `translateX(-100%)` : `translateX(100%)`)
                    : 'translateX(0)',
                // Bloqueante va por encima del ActionDock (z-100); los demás siguen en z-45
                zIndex: blockingOverlay ? 110 : 40 + (!open || isCollapsed ? 0 : 5),
                // If full size, use 100vw but keep offset for layering if needed
                // A pantalla completa nunca más ancho que el viewport menos el riel (móvil: riel 0)
                maxWidth: size === "full" ? '100vw' : fullViewport ? `min(${typeof calculatedWidth === 'number' ? `${calculatedWidth}px` : calculatedWidth}, calc(100vw - var(--tool-rail-width, 0px)))` : (typeof calculatedWidth === 'number' ? `${calculatedWidth}px` : calculatedWidth),
                width: size === "full" ? '100vw' : (typeof calculatedWidth === 'number' ? `${calculatedWidth}px` : calculatedWidth),
                '--stack-offset': `${offset}px`
            } as CSSProperties}
        >
            <SheetTitle className="sr-only">{tabLabel}</SheetTitle>
            <SheetDescription className="sr-only">Panel lateral para {tabLabel}</SheetDescription>

            {/* Vertical Tab (Solapa) - Only visible when collapsed AND open */}
            {!(hideTab !== undefined ? hideTab : variant === "global") && (
                <div
                    onClick={() => isCollapsed && onOpenChange(true)}
                    className={cn(
                        "absolute top-0 right-full w-[42px] h-[180px] bg-primary/95 backdrop-blur-md rounded-l-lg border-l border-y border-primary/20 shadow-[-15px_0_30px_oklch(0.12_0.02_240_/_0.3)] flex flex-col items-center justify-center cursor-pointer transition-all duration-500 overflow-hidden group",
                        (isCollapsed && open) ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
                    )}
                    style={{
                        top: verticalOffset,
                        marginTop: '-90px', // Replaces translateY(-50%) to avoid webkit nested transform compositing bugs
                    }}
                    role="button"
                    tabIndex={isCollapsed && open ? 0 : -1}
                    onKeyDown={(e) => { if (isCollapsed && open && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onOpenChange(true) } }}
                    aria-label={`Expandir panel ${tabLabel}`}
                >
                    <div className={cn("flex flex-col items-center gap-4 py-4", fadeInClass({ from: "right", distance: 4, duration: 700 }))}>
                        <div className="relative">
                            <Icon className="h-6 w-6 text-primary-foreground/90 group-hover:scale-110 transition-transform" />
                            {badge !== undefined && badge > 0 && (
                                <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-[16px] flex items-center justify-center bg-destructive text-destructive-foreground text-4xs font-bold rounded-full px-1 shadow-card border-2 border-primary/95">
                                    {badge > 99 ? '99+' : badge}
                                </span>
                            )}
                        </div>
                        <div className="flex flex-col items-center whitespace-nowrap">
                            <span className="text-xs font-bold text-primary-foreground [writing-mode:vertical-rl] rotate-180 tracking-looser leading-none">
                                {tabLabel}
                            </span>
                        </div>
                    </div>
                </div>
            )}

            {/* Content with staggered premium entrance — GPU-only (opacity + transform), reduced-motion safe */}
            <div
                className={cn(
                    "flex-1 flex flex-col min-h-0",
                    open && !isCollapsed && fadeInClass({ from: "right", distance: 4, ease: "premium" })
                )}
                style={open && !isCollapsed ? ({
                    animationDuration: "0.2s",
                    animationDelay: "0.06s",
                } as CSSProperties) : undefined}
            >
                {children}
            </div>
        </SheetContent>
        </Sheet>
    )
}

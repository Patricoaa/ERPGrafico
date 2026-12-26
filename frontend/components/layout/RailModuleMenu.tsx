"use client"

import { useEffect, useRef } from "react"
import type { LucideIcon } from "lucide-react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import type { NavigationConfig } from "@/components/providers/HeaderProvider"
import { ModuleNavTree } from "./ModuleNavTree"
import { SidebarNavItem } from "./SidebarNavItem"

interface RailModuleMenuProps {
    label: string
    icon: LucideIcon
    isActive: boolean
    navigation: NavigationConfig | undefined
    onNavigate?: () => void
    /** Un solo menú abierto a la vez: el riel decide cuál (P1-4). */
    open: boolean
    onOpenChange: (open: boolean) => void
}

/** Margen para cruzar del icono al panel sin que se cierre. */
const CLOSE_DELAY_MS = 150

/** Módulo del riel colapsado: sus vistas en un panel flotante, por puntero o teclado (ADR-0235). */
export function RailModuleMenu({ label, icon, isActive, navigation, onNavigate, open, onOpenChange: setOpen }: RailModuleMenuProps) {
    const byPointer = useRef(false)
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

    // Un cierre pendiente no debe avisar cuando el riel ya no está.
    useEffect(() => () => clearTimeout(timer.current), [])

    const hoverIn = () => {
        clearTimeout(timer.current)
        byPointer.current = true
        setOpen(true)
    }
    const hoverOut = () => {
        clearTimeout(timer.current)
        timer.current = setTimeout(() => setOpen(false), CLOSE_DELAY_MS)
    }

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <SidebarNavItem
                    label={label}
                    icon={icon}
                    isActive={isActive}
                    collapsed
                    // El clic abre y no alterna: con el puntero el panel ya está abierto y se cerraría.
                    onClick={(event) => { event.preventDefault(); setOpen(true) }}
                    onMouseEnter={hoverIn}
                    onMouseLeave={hoverOut}
                    onKeyDown={() => { byPointer.current = false }}
                />
            </PopoverTrigger>
            <PopoverContent
                side="right"
                align="start"
                className="w-56 p-1.5"
                onMouseEnter={hoverIn}
                onMouseLeave={hoverOut}
                // Al pasar el puntero el foco no se mueve; al abrir con teclado entra al panel.
                onOpenAutoFocus={(event) => { if (byPointer.current) event.preventDefault() }}
                // Con el puntero tampoco se devuelve el foco al icono al cerrar: lo robaría al módulo vecino.
                onCloseAutoFocus={(event) => { if (byPointer.current) event.preventDefault() }}
            >
                <p className="px-2 py-1 text-xs font-semibold text-foreground">{label}</p>
                {navigation && (
                    <ModuleNavTree navigation={navigation} onNavigate={() => { setOpen(false); onNavigate?.() }} renderDepth={1} />
                )}
            </PopoverContent>
        </Popover>
    )
}

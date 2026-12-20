"use client"

import * as React from "react"
import Link from "next/link"
import { ChevronRight, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { DynamicIcon } from "@/components/shared"
import { Button } from "@/components/ui/button"

/**
 * Fila base del panel de módulo (patrón ERPNext v16, ADR-0079).
 * Se renderiza como `Link` (href), `button` (onClick) o cabecera de grupo (`expanded`).
 */
interface SidebarNavItemProps extends Omit<React.HTMLAttributes<HTMLElement>, "onClick"> {
    label: string
    href?: string
    onClick?: React.MouseEventHandler<HTMLElement>
    icon?: LucideIcon
    iconName?: string
    isActive?: boolean
    /** Sangría de sub-ítems (0 = raíz). Los sub-ítems no muestran ícono. */
    depth?: number
    /** Si está definido, la fila es cabecera de grupo colapsable. */
    expanded?: boolean
    /** Contenido a la derecha (badge, contador…). */
    trailing?: React.ReactNode
    /** Riel colapsado: solo el icono; la etiqueta pasa a ser el nombre accesible. */
    collapsed?: boolean
    className?: string
}

export const SidebarNavItem = React.forwardRef<HTMLElement, SidebarNavItemProps>(function SidebarNavItem(
    { label, href, onClick, icon: Icon, iconName, isActive, depth = 0, expanded, trailing, collapsed = false, className, title, ...rest },
    ref,
) {
    const isGroup = expanded !== undefined
    const showIcon = depth === 0 && (Icon || iconName)

    const classes = cn(
        "group/navitem relative flex w-full cursor-pointer items-center gap-2 h-control-sm rounded-sm px-2 text-xs text-left outline-none transition-colors",
        "focus-visible:ring-2 focus-visible:ring-ring",
        depth === 1 && "pl-8 text-foreground/75",
        depth === 2 && "pl-11 text-muted-foreground",
        depth >= 3 && "pl-14 text-muted-foreground",
        isActive
            ? "bg-card text-foreground font-semibold before:pointer-events-none before:absolute before:left-0 before:top-[5px] before:bottom-[5px] before:w-[3px] before:rounded-r-[3px] before:bg-primary"
            : "text-foreground/80 hover:bg-foreground/5 hover:text-foreground",
        collapsed && "justify-center px-0",
        className,
    )
    const hint = title ?? label

    const content = (
        <>
            {showIcon && (
                Icon
                    ? <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                    : <DynamicIcon name={iconName ?? ""} className="h-4 w-4 shrink-0 text-muted-foreground" />
            )}
            <span className={collapsed ? "sr-only" : "flex-1 min-w-0 truncate"}>{label}</span>
            {!collapsed && trailing}
            {!collapsed && isGroup && (
                <ChevronRight
                    className={cn(
                        "h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none",
                        expanded && "rotate-90",
                    )}
                    aria-hidden
                />
            )}
        </>
    )

    if (href && !isGroup) {
        return (
            <Link
                ref={ref as React.Ref<HTMLAnchorElement>}
                href={href}
                className={classes}
                title={hint}
                onClick={onClick}
                aria-current={isActive ? "page" : undefined}
                {...rest}
            >
                {content}
            </Link>
        )
    }

    return (
        <Button variant="unstyled"
            ref={ref as React.Ref<HTMLButtonElement>}
            type="button"
            onClick={onClick}
            className={cn(classes, "font-normal", !collapsed && "justify-start", isActive && "font-medium")}
            title={hint}
            aria-expanded={isGroup ? expanded : undefined}
            {...(rest as React.ButtonHTMLAttributes<HTMLButtonElement>)}
        >
            {content}
        </Button>
    )
})

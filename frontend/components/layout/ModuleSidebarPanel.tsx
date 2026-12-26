"use client"

import Image from "next/image"
import Link from "next/link"
import { useState } from "react"
import { usePathname } from "next/navigation"
import { CalendarCheck, PanelLeftClose, PanelLeftOpen, Settings } from "lucide-react"
import type { NavigationConfig } from "@/components/providers/HeaderProvider"
import { Can } from "@/components/auth"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { useAuth } from "@/contexts/AuthContext"
import { useBranding } from "@/contexts/BrandingProvider"
import { getHomeUrl, getModuleConfig, getModuleIcon, TODAY_URL } from "@/lib/module-registry"
import { todayBlocks } from "@/lib/today-blocks"
import { ModuleNavTree } from "./ModuleNavTree"
import { RailModuleMenu } from "./RailModuleMenu"
import { cn } from "@/lib/utils"
import { getFallbackModuleNavigation } from "./module-nav-fallback"
import { SidebarNavItem } from "./SidebarNavItem"
import { SidebarQuickActions } from "./SidebarQuickActions"
import { UserSidebarMenu } from "./UserSidebarMenu"

interface ModuleSidebarPanelProps {
    currentModuleId: string
    /** Navegación publicada por el `[Module]Header` (estable por módulo, ver DashboardShell). */
    navigation?: NavigationConfig
    onNavigate?: () => void
    onProfileOpen: () => void
    onSettingsOpen?: () => void
    /** Solo iconos (ADR-0235). El drawer móvil nunca se colapsa. */
    collapsed?: boolean
    /** Sin él no se ofrece el botón de contraer. */
    onToggleCollapsed?: () => void
}

const MODULE_CLUSTERS: { id: "ops" | "finance" | "admin"; moduleIds: string[] }[] = [
    { id: "ops", moduleIds: ["sales", "contacts", "inventory", "production", "purchasing"] },
    { id: "finance", moduleIds: ["accounting", "treasury", "finances"] },
    { id: "admin", moduleIds: ["hr", "security"] },
]

/**
 * Panel único de navegación (ADR-0162): identidad de la empresa, módulos como primer
 * nivel y, bajo el activo, sus vistas. Pie con Punto de Venta, Configuración y Cuenta.
 * En móvil se renderiza dentro del `Sheet` de `DashboardShell`; las herramientas
 * viven en la barra de pestañas (ADR-0162 Enmienda 4).
 */
export function ModuleSidebarPanel({ currentModuleId, navigation, onNavigate, onProfileOpen, onSettingsOpen, collapsed = false, onToggleCollapsed }: ModuleSidebarPanelProps) {
    const { logo, company } = useBranding()
    const { can } = useAuth()
    const pathname = usePathname()
    const hasToday = todayBlocks(can).length > 0
    const companyName = company?.trade_name || company?.name || "ERP"
    const initials = companyName?.substring(0, 2).toUpperCase() || "ERP"
    // Todos los módulos del primer nivel son acordeones sin redirección (Enmienda 1, ADR-0162).
    // Solo uno abierto a la vez; el activo arranca abierto (`undefined` = aún sin interacción).
    const [openModule, setOpenModule] = useState<string | null | undefined>(undefined)
    // Riel colapsado: el módulo cuyo panel flotante está abierto (uno solo).
    const [railOpenId, setRailOpenId] = useState<string | null>(null)
    const expandedModule = openModule === undefined ? currentModuleId : openModule
    const toggleModule = (modId: string) => setOpenModule(expandedModule === modId ? null : modId)

    return (
        <div className={cn("shrink-0 h-full flex flex-col bg-sidebar-surface", collapsed ? "w-14" : "w-56")}>
            {/* Cabecera: identidad de empresa alineada a la izquierda */}
            <TooltipProvider delayDuration={0}>
                <div className={cn("shrink-0 h-12 flex items-center px-2", collapsed && "justify-center")}>
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <Link
                                href={getHomeUrl(can) ?? "/"}
                                onClick={onNavigate}
                                aria-label="Inicio"
                                className="flex min-w-0 items-center gap-2 rounded-sm px-1 py-1"
                            >
                                {logo ? (
                                    <div className="relative h-7 w-7 shrink-0 overflow-hidden rounded-sm">
                                        <Image src={logo} alt={companyName} fill className="object-contain" />
                                    </div>
                                ) : (
                                    <div className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary">
                                        <span className="text-xs font-bold text-primary-foreground">{initials}</span>
                                    </div>
                                )}
                                <span className={collapsed ? "sr-only" : "flex min-w-0 flex-col"}>
                                    <span className="min-w-0 truncate text-sm font-semibold tracking-tight text-foreground">{companyName}</span>
                                    <span className="min-w-0 truncate text-2xs text-muted-foreground">ERP Gráfico</span>
                                </span>
                            </Link>
                        </TooltipTrigger>
                        <TooltipContent side="right" className="font-semibold text-xs border-border/50">{companyName}</TooltipContent>
                    </Tooltip>
                </div>
            </TooltipProvider>

            {/* Primer nivel = módulos como acordeones; la fila nunca navega */}
            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-2 py-2 flex flex-col gap-3">
                <nav aria-label="Módulos y vistas" className="flex flex-col gap-3">
                    {hasToday && (
                        <SidebarNavItem
                            label="Hoy"
                            href={TODAY_URL}
                            icon={CalendarCheck}
                            isActive={pathname === TODAY_URL}
                            collapsed={collapsed}
                            onClick={onNavigate}
                        />
                    )}
                    {MODULE_CLUSTERS.map((cluster) => (
                        <div key={cluster.id} className="flex flex-col gap-px">
                            {cluster.moduleIds.map(modId => {
                                const mod = getModuleConfig(modId)
                                if (!mod) return null
                                const isActive = modId === currentModuleId
                                const Icon = getModuleIcon(modId)
                                const moduleNav = isActive && navigation?.tabs.length
                                    ? navigation
                                    : getFallbackModuleNavigation(modId)
                                const expanded = expandedModule === modId
                                if (collapsed) {
                                    return (
                                        <Can key={modId} permission={mod.permission}>
                                            <RailModuleMenu
                                                label={mod.label}
                                                icon={Icon}
                                                isActive={isActive}
                                                navigation={moduleNav}
                                                onNavigate={onNavigate}
                                                open={railOpenId === modId}
                                                // Cerrar solo vale si sigue abierto este mismo: el cierre diferido de un módulo
                                                // no debe cerrar el que se abrió después.
                                                onOpenChange={(next) => setRailOpenId((current) => next ? modId : current === modId ? null : current)}
                                            />
                                        </Can>
                                    )
                                }
                                return (
                                    <Can key={modId} permission={mod.permission}>
                                        <div className="flex flex-col gap-px">
                                            <SidebarNavItem
                                                label={mod.label}
                                                icon={Icon}
                                                expanded={expanded}
                                                onClick={() => toggleModule(modId)}
                                            />
                                            {expanded && moduleNav && (
                                                <ModuleNavTree navigation={moduleNav} onNavigate={onNavigate} renderDepth={1} embedded />
                                            )}
                                        </div>
                                    </Can>
                                )
                            })}
                        </div>
                    ))}
                </nav>
            </div>

            {/* Pie: Punto de Venta sobre Configuración global y Cuenta */}
            <div className="shrink-0 px-2 py-2 flex flex-col gap-px">
                <SidebarQuickActions collapsed={collapsed} />
                <Can permission="core.change_companysettings">
                    <SidebarNavItem
                        label="Configuración"
                        href="/settings"
                        icon={Settings}
                        isActive={currentModuleId === "settings"}
                        collapsed={collapsed}
                        onClick={(e) => {
                            if (onSettingsOpen) {
                                e.preventDefault()
                                onSettingsOpen()
                            }
                            onNavigate?.()
                        }}
                    />
                </Can>
                <UserSidebarMenu variant={collapsed ? "icon" : "row"} onProfileOpen={onProfileOpen} onNavigate={onNavigate} />
                {onToggleCollapsed && (
                    <SidebarNavItem
                        label={collapsed ? "Expandir menú" : "Contraer menú"}
                        title={collapsed ? "Expandir menú (Ctrl B)" : "Contraer menú (Ctrl B)"}
                        icon={collapsed ? PanelLeftOpen : PanelLeftClose}
                        collapsed={collapsed}
                        onClick={onToggleCollapsed}
                    />
                )}
            </div>
        </div>
    )
}

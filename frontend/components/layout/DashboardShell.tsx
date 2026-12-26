"use client"

import { Button } from "@/components/ui/button"
import { useCallback, useState } from "react"
import dynamic from "next/dynamic"
import { usePathname } from "next/navigation"
import { Toaster } from "@/components/ui/sonner"
import { cn } from "@/lib/utils"
import { useGlobalModals } from "@/components/providers/GlobalModalProvider"
import { ModuleSidebarPanel } from "./ModuleSidebarPanel"
import { WorkspaceTabBar } from "./WorkspaceTabBar"
import { useHeader } from "@/components/providers/HeaderProvider"

import { Skeleton } from "@/components/ui/skeleton"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import { PrepressPanel, UniversalSearch, fadeInClass } from '@/components/shared'
import { WorkspaceTools } from "./WorkspaceTools"
import { useToolPanels } from "./useToolPanels"
import { useRailCollapsed } from "./useRailCollapsed"
import { Menu } from "lucide-react"
import { useAuth } from "@/contexts/AuthContext"
import { searchDestinations } from "@/lib/search-destinations"

// Lazy load: solo se compilan al abrirse, no en la carga inicial de cada página
const TaskInboxModal = dynamic(
    () => import("@/features/workflow/components/TaskInboxModal").then(m => ({ default: m.TaskInboxModal })),
    { ssr: false }
)

const CostCalculatorModal = dynamic(
    () => import("@/features/inventory/components/CostCalculatorModal").then(m => ({ default: m.CostCalculatorModal })),
    { ssr: false },
)

const ProfileSettingsModal = dynamic(
    () => import("@/features/profile").then(m => ({ default: m.ProfileSettingsModal })),
    { ssr: false },
)

const GlobalSettingsModal = dynamic(
    () => import("@/features/settings").then(m => ({ default: m.GlobalSettingsModal })),
    { ssr: false },
)

// ADR-0109: pide el motivo si un movimiento toca una caja POS con sesión abierta
const POSExternalReasonModal = dynamic(
    () => import("@/features/treasury").then(m => ({ default: m.POSExternalReasonModal })),
    { ssr: false },
)

interface DashboardShellProps {
    children: React.ReactNode
    /** Insignia de la Bandeja; la calcula `app/(dashboard)` porque la capa genérica no importa features. */
    pendingTasksCount?: number
}

function DashboardShellInner({ children, pendingTasksCount = 0 }: DashboardShellProps) {
    const pathname = usePathname()

    const {
        isSearchOpen, setSearchOpen,
        isCalculatorOpen, openCalculator, closeCalculator, hasOpenedCalculator,
        isInboxOpen, openInbox, closeInbox,
    } = useToolPanels()
    const { can } = useAuth()
    const findDestinations = useCallback((query: string) => searchDestinations(can, query), [can])
    const [isMobileNavOpen, setIsMobileNavOpen] = useState(false)
    const [railCollapsed, toggleRail] = useRailCollapsed()
    const [isProfileSettingsOpen, setIsProfileSettingsOpen] = useState(false)
    const [isGlobalSettingsOpen, setIsGlobalSettingsOpen] = useState(false)

    const currentModuleId = pathname.split('/').filter(Boolean)[0] || 'dashboard'

    const { config, moduleNavigation } = useHeader()
    const { totalSheetsWidth } = useGlobalModals()

    // La navegación del módulo sobrevive a PageHeaders anidados sin `navigation` (ADR-0079)
    const nav = config?.navigation
        ?? (moduleNavigation?.moduleId === currentModuleId ? moduleNavigation.navigation : undefined)

    // Bandeja, calculadora, buscador y configuración son modales: no desplazan el
    // contenido ni el ActionDock. La repulsión sigue vigente para los drawers de
    // entidad, gestionada por GlobalModalProvider.

    // Estado, acciones y controles de la vista: viven en el extremo derecho de la barra de trabajo.
    const pageActions = config ? (
        <div className="flex items-center gap-2 min-w-0">
            {/* Always mounted so screen readers announce status changes. */}
            <div aria-live="polite" className="contents">
            {config.status && (
                config.status.type === 'saving' ? (
                    <Skeleton className="px-2 py-0.5 rounded-full text-2xs font-bold uppercase tracking-wider border shrink-0 bg-primary/20 text-primary border-primary/20 flex items-center justify-center">
                        {config.status.label}
                    </Skeleton>
                ) : (
                    <div className={cn(
                        "px-2 py-0.5 rounded-full text-2xs font-bold uppercase tracking-wider border shrink-0",
                        config.status.type === 'synced' && "bg-success/10 text-success-text border-success/20",
                        config.status.type === 'error' && "bg-destructive/10 text-destructive border-destructive/20",
                        !config.status.type && "bg-muted text-muted-foreground border-border"
                    )}>
                        {config.status.label}
                    </div>
                )
            )}
            </div>

            {config.titleActions && (
                <div className="flex items-center">
                    {config.titleActions}
                </div>
            )}

            {config.children && (
                <div className="flex items-center gap-2 pl-3 border-l border-border shrink-0">
                    {config.children}
                </div>
            )}
        </div>
    ) : null

    const tools = (
        <WorkspaceTools
            pendingTasksCount={pendingTasksCount}
            onSearchOpen={() => setSearchOpen(true)}
            onCalculatorOpen={openCalculator}
            onInboxOpen={openInbox}
        />
    )

    const sidebar = (onNavigate?: () => void, rail?: { collapsed: boolean; onToggleCollapsed: () => void }) => (
        <ModuleSidebarPanel
            {...rail}
            currentModuleId={currentModuleId}
            navigation={nav}
            onNavigate={onNavigate}
            onProfileOpen={() => setIsProfileSettingsOpen(true)}
            onSettingsOpen={() => setIsGlobalSettingsOpen(true)}
        />
    )

    return (
        <div className="flex min-h-0 flex-1 bg-background overflow-hidden font-sans">
            {/* Primer foco del teclado: salta el riel y la barra de pestañas */}
            <a
                href="#main-content"
                className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-sm focus:bg-primary focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-primary-foreground"
            >
                Saltar al contenido
            </a>

            {/* ── SIDEBAR (riel de módulos + panel del módulo, ADR-0079) ───── */}
            <aside className="hidden md:flex h-full shrink-0 z-40 border-r border-border/60">
                {sidebar(undefined, { collapsed: railCollapsed, onToggleCollapsed: toggleRail })}
            </aside>

            {/* Móvil: el panel único se abre como drawer */}
            <Sheet open={isMobileNavOpen} onOpenChange={setIsMobileNavOpen}>
                <SheetContent side="left" hideCloseButton className="w-56 max-w-[90vw] p-0">
                    <SheetTitle className="sr-only">Navegación</SheetTitle>
                    {sidebar(() => setIsMobileNavOpen(false))}
                </SheetContent>
            </Sheet>

            <div className="flex-1 flex flex-col min-w-0">
                {/* ── BARRA DE TRABAJO: primer panel del viewport (ADR-0101). Mide --header-height:
                     los paneles laterales abren debajo, así las acciones no se desplazan. ── */}
                <WorkspaceTabBar
                    page={config ? { title: config.title, description: config.description, icon: config.icon, iconName: config.iconName, isLoading: config.isLoading } : null}
                    breadcrumbs={nav?.breadcrumbs}
                    actions={pageActions}
                    tools={tools}
                    leading={
                        <Button
                            variant="ghost"
                            size="icon"
                            className="md:hidden h-control-sm w-8 shrink-0 mb-0.5"
                            onClick={() => setIsMobileNavOpen(true)}
                            aria-label="Abrir navegación"
                        >
                            <Menu className="h-4 w-4" />
                        </Button>
                    }
                />

                {/* Bajo la barra de trabajo: contenido a todo el ancho (las herramientas viven en la barra) */}
                <div className="flex-1 min-h-0 flex">
                    {/* ── CONTENT AREA (se repliega ante sheets globales) ─────── */}
                    <div
                        className="flex-1 min-w-0 min-h-0 flex flex-col relative"
                        style={{ marginRight: `${totalSheetsWidth}px` }}
                    >
                        <PrepressPanel
                            as="main"
                            id="main-content"
                            className="flex-1 flex flex-col overflow-hidden relative flush-panel"
                        >
                            <div
                                className={cn("w-full flex-1 flex flex-col min-h-0", fadeInClass({ ease: "premium" }))}
                                style={{
                                    animationDuration: "0.35s",
                                    "--tw-enter-translate-y": "8px",
                                } as React.CSSProperties}
                            >
                                {children}
                            </div>
                        </PrepressPanel>
                    </div>
                </div>
            </div>

            {/* Único buscador universal: lo abren las herramientas de la barra y Ctrl+K */}
            <UniversalSearch open={isSearchOpen} onOpenChange={setSearchOpen} renderTrigger={() => null} findDestinations={findDestinations} />

            {/* Bandeja de entrada: modal md, como el buscador universal */}
            <TaskInboxModal open={isInboxOpen} onOpenChange={(open) => { if (!open) closeInbox() }} />

            {/* Calculadora: modal 2xl; montada tras la primera apertura para conservar lo cargado */}
            {hasOpenedCalculator && (
                <CostCalculatorModal open={isCalculatorOpen} onOpenChange={(open) => { if (!open) closeCalculator() }} />
            )}

            {isProfileSettingsOpen && (
                <ProfileSettingsModal onOpenChange={setIsProfileSettingsOpen} />
            )}

            {isGlobalSettingsOpen && (
                <GlobalSettingsModal onOpenChange={setIsGlobalSettingsOpen} />
            )}

            <POSExternalReasonModal />
            <Toaster />
        </div>
    )
}

export function DashboardShell({ children, pendingTasksCount }: DashboardShellProps) {
    return (
        <DashboardShellInner pendingTasksCount={pendingTasksCount}>{children}</DashboardShellInner>
    )
}

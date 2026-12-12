"use client"

import { LogOut, Monitor, Moon, Sun, User } from "lucide-react"
import { useTheme } from "next-themes"
import { useAuth } from "@/contexts/AuthContext"
import { useThemeSync } from "@/hooks/useThemeSync"
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Blobatar } from "@/components/ui/blobatar"
import { Button } from "@/components/ui/button"

interface UserSidebarMenuProps {
    onProfileOpen: () => void
    onNavigate?: () => void
    /** `row` para el pie del panel (ADR-0162); `icon` para el extinto riel de módulos. */
    variant?: "row" | "icon"
}

const THEME_OPTIONS = [
    { value: "light", label: "Modo claro", Icon: Sun },
    { value: "dark", label: "Modo oscuro", Icon: Moon },
    { value: "system", label: "Preferencia del sistema", Icon: Monitor },
] as const

/**
 * Menú del avatar: perfil y sesión. En el panel se muestra como fila con el usuario real;
 * las notificaciones viven en la Bandeja de Entrada (pestaña Avisos).
 */
export function UserSidebarMenu({ onProfileOpen, onNavigate, variant = "row" }: UserSidebarMenuProps) {
    const { logout, user } = useAuth()
    const { theme } = useTheme()
    const { changeTheme, isSyncing } = useThemeSync()
    const userLabel = user?.username || "Usuario"
    const displayName = [user?.first_name, user?.last_name].filter(Boolean).join(" ") || userLabel
    const roleLabel = user?.groups?.[0]?.name || "Sin Rol"

    const changeThemeIfValid = (value: string) => {
        if (value === "light" || value === "dark" || value === "system") changeTheme(value)
    }

    const rowTrigger = (
        <Button
            type="button"
            variant="ghost"
            className="group/navitem h-control-sm w-full cursor-pointer justify-start gap-2 px-2 text-xs font-normal text-foreground/80 hover:bg-foreground/5 hover:text-foreground"
        >
            <Blobatar name={userLabel} className="h-4 w-4 shrink-0 rounded-full" blobatar={{ animate: "hover" }} />
            <span className="flex min-w-0 flex-1 flex-col text-left">
                <span className="truncate text-xs font-medium text-foreground">{displayName}</span>
                <span className="truncate text-2xs text-muted-foreground">{roleLabel}</span>
            </span>
        </Button>
    )

    const iconTrigger = (
        <Button
            variant="outline"
            size="icon"
            aria-label={userLabel}
            className="h-control-sm w-8 cursor-pointer rounded-full text-foreground/50 hover:bg-accent hover:text-accent-foreground transition-all duration-200 active:scale-95 border-0 bg-transparent shadow-none"
        >
            <Blobatar name={userLabel} className="h-full w-full rounded-full bg-transparent" />
        </Button>
    )

    return (
        <TooltipProvider delayDuration={0}>
            <DropdownMenu>
                {variant === "row" ? (
                    <DropdownMenuTrigger asChild>{rowTrigger}</DropdownMenuTrigger>
                ) : (
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <DropdownMenuTrigger asChild>{iconTrigger}</DropdownMenuTrigger>
                        </TooltipTrigger>
                        <TooltipContent side="right">
                            {userLabel}
                        </TooltipContent>
                    </Tooltip>
                )}
                <DropdownMenuContent className="w-64 border-sidebar-border shadow-overlay p-0" align="end" side="right" sideOffset={12}>
                    <DropdownMenuLabel className="font-normal p-1.5">
                        <div className="flex items-center gap-2 rounded-lg bg-muted p-1.5">
                            <Blobatar name={userLabel} className="h-7 w-7 rounded-md" />
                            <div className="flex flex-col">
                                <p className="text-xs font-bold text-foreground leading-tight">
                                    {[user?.first_name, user?.last_name].filter(Boolean).join(' ') || userLabel}
                                </p>
                                <p className="text-3xs uppercase text-muted-foreground leading-tight">{user?.groups?.[0]?.name || 'Sin Rol'}</p>
                            </div>
                        </div>
                    </DropdownMenuLabel>

                    <DropdownMenuSeparator />
                    <div className="p-1">
                        <DropdownMenuItem onClick={() => { onProfileOpen(); onNavigate?.() }} className="cursor-pointer">
                            <User className="mr-3 h-4 w-4 text-primary" />
                            <span className="text-xs">Perfil</span>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        {/* Atajo de tema (ADR-0162 Enmienda 6). menuitemradio, no ToggleGroup: el menú de Radix
                            bloquea Tab y su roving focus solo recorre ítems registrados. `onSelect` mantiene abierto. */}
                        <div className="flex items-center justify-between gap-2 px-2 py-1.5">
                            <span className="text-xs text-muted-foreground">Tema</span>
                            <DropdownMenuRadioGroup
                                value={theme ?? ""}
                                onValueChange={changeThemeIfValid}
                                aria-label="Tema"
                                className="flex items-center gap-0.5 rounded-sm border border-border bg-muted p-0.5"
                            >
                                {THEME_OPTIONS.map(({ value, label, Icon }) => (
                                    <DropdownMenuRadioItem
                                        key={value}
                                        value={value}
                                        disabled={isSyncing}
                                        onSelect={(event) => event.preventDefault()}
                                        aria-label={label}
                                        title={label}
                                        className="h-control-sm w-8 justify-center rounded-sm p-0 text-muted-foreground focus:bg-transparent focus:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset data-[state=checked]:bg-background data-[state=checked]:text-foreground data-[state=checked]:shadow-sm [&>span]:hidden"
                                    >
                                        <Icon className="size-4" aria-hidden="true" />
                                    </DropdownMenuRadioItem>
                                ))}
                            </DropdownMenuRadioGroup>
                        </div>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={() => logout()} className="text-destructive focus:text-destructive cursor-pointer">
                            <LogOut className="mr-3 h-4 w-4" />
                            <span className="text-xs font-medium">Cerrar Sesión</span>
                        </DropdownMenuItem>
                    </div>
                </DropdownMenuContent>
            </DropdownMenu>
        </TooltipProvider>
    )
}

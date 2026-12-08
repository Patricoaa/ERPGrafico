import { useAuth } from "@/contexts/AuthContext"
import { useServerDate } from "@/hooks/useServerDate"
import { DEBUG_TOOLS_BUILD_ENABLED } from "@/lib/debug-tools"

/**
 * Las herramientas de depuración exigen tres llaves: build de dev/pruebas,
 * `debug_tools` del servidor y un superusuario (ADR-0192).
 */
export function useDebugToolsAccess(): boolean {
    const { debugTools } = useServerDate()
    const { user } = useAuth()
    return DEBUG_TOOLS_BUILD_ENABLED && debugTools && user?.is_superuser === true
}

/** Quita la pestaña «Depuración» cuando el usuario no tiene acceso. */
export function visibleSettingsTabs<T extends { value: string }>(tabs: readonly T[], canDebug: boolean): T[] {
    return tabs.filter((tab) => tab.value !== "debug" || canDebug)
}

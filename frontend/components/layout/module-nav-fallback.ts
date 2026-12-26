import type { NavigationConfig, NavigationTabConfig } from "@/components/providers/HeaderProvider"
import type { NavTabConfig } from "@/lib/navigation-types"
import { MODULE_TABS } from "@/lib/navigation/module-tabs"

/**
 * Árbol de vistas para los módulos que no son el activo. El shell sólo recibe
 * el `navigation` del módulo actual (HeaderProvider.moduleNavigation), así que
 * el primer nivel necesita una fuente adicional para poder desplegar cualquier
 * módulo. Reutiliza las constantes canónicas `*_TABS`; el módulo activo siempre
 * usa la navegación publicada por su `[Module]Header` (con bancos y preferencias
 * de vista resueltos).
 */
const toNavTab = (tab: NavTabConfig): NavigationTabConfig => ({
    value: tab.value,
    label: tab.label,
    href: tab.href,
    iconName: tab.iconName,
    ...(tab.subTabs?.length ? { subTabs: tab.subTabs.map(toNavTab) } : {}),
})

/** Navegación de un módulo inactivo; `undefined` si no publica vistas. */
export function getFallbackModuleNavigation(moduleId: string): NavigationConfig | undefined {
    const tabs = MODULE_TABS[moduleId]
    if (!tabs?.length) return undefined
    return { tabs: tabs.map(toNavTab), activeValue: "" }
}

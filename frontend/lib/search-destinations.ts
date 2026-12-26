import { MODULE_REGISTRY, TODAY_URL, type ModuleConfig } from "@/lib/module-registry"
import type { NavTabConfig } from "@/lib/navigation-types"
import { MODULE_TABS } from "@/lib/navigation/module-tabs"
import { buildBankSubTabs } from "@/lib/navigation/treasury"
import { todayBlocks } from "@/lib/today-blocks"

/** Un destino de Ctrl K: una pantalla o una acción, no un registro (ADR-0246). */
export interface SearchDestination {
    id: string
    title: string
    /** Lo que aparece a la derecha: «Pantalla» o «Acción». */
    kind: "Pantalla" | "Acción"
    href: string
    /** Módulo de una pantalla interna: «Documentos» existe en Ventas y en Compras. */
    context?: string
    /** Nombre de ícono de lucide (`DynamicIcon`). */
    icon: string
    /** Otras formas de pedirlo: «ot» encuentra «Nueva orden de trabajo». */
    keywords: string[]
}

interface ActionDef extends Omit<SearchDestination, "kind"> {
    permission: string
}

/** Acciones frecuentes. Cada una exige el permiso que ya exige su pantalla. */
const ACTIONS: ActionDef[] = [
    { id: "new-work-order", title: "Nueva orden de trabajo", href: "/production/orders?new=true", icon: "factory", keywords: ["ot", "orden", "trabajo", "produccion", "crear"], permission: "production.add_workorder" },
    { id: "pos", title: "Abrir el punto de venta", href: "/sales/pos", icon: "shopping-cart", keywords: ["pos", "caja", "vender", "venta", "boleta"], permission: "sales.add_saleorder" },
    { id: "pos-sessions", title: "Sesiones de caja", href: "/sales/sessions", icon: "wallet", keywords: ["cierre", "caja", "arqueo", "pos"], permission: "sales.view_dashboard_sales" },
]

const normalize = (text: string): string => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim()

/** Coincide al inicio de una palabra: «ot» no debe traer «Cuotas» entre las pantallas internas. */
const startsWord = (text: string, q: string): boolean => ` ${normalize(text)}`.includes(` ${q}`)

/** Vistas internas de un módulo, a cualquier profundidad. Una pestaña y su primera subpestaña pueden ser la misma pantalla. */
function innerScreens(mod: ModuleConfig): SearchDestination[] {
    const found = new Map<string, SearchDestination>()
    const visit = (tabs: NavTabConfig[]) => {
        for (const tab of tabs) {
            // Los bancos concretos son datos; aquí solo van las vistas comunes a todos.
            const subTabs = tab.value === "bank-center" ? buildBankSubTabs([]) : tab.subTabs
            const id = `${tab.headerTitle}@${tab.href}`
            if (!found.has(id)) {
                found.set(id, { id: `${mod.id}:${id}`, title: tab.headerTitle, kind: "Pantalla", href: tab.href, icon: tab.iconName, context: mod.label, keywords: [tab.label] })
            }
            if (subTabs?.length) visit(subTabs)
        }
    }
    visit(MODULE_TABS[mod.id] ?? [])
    return [...found.values()]
}

const visibleModules = (can: (permission: string) => boolean): ModuleConfig[] =>
    Object.values(MODULE_REGISTRY).filter((mod) => !mod.permission || can(mod.permission))

/** Pantallas de primer nivel que la persona puede abrir: «Hoy» y cada módulo visible. */
function screens(can: (permission: string) => boolean): SearchDestination[] {
    const today: SearchDestination[] = todayBlocks(can).length > 0
        ? [{ id: "today", title: "Hoy", kind: "Pantalla", href: TODAY_URL, icon: "calendar-check", keywords: ["inicio", "pendientes"] }]
        : []
    const modules = visibleModules(can).map((mod): SearchDestination => ({ id: mod.id, title: mod.label, kind: "Pantalla", href: mod.defaultUrl, icon: mod.iconName, keywords: [mod.headerTitle] }))
    return [...today, ...modules]
}

/**
 * Destinos que coinciden con lo escrito. Con el campo vacío ofrece solo las acciones; con texto, filtra por título y palabras clave sin acentos ni mayúsculas.
 */
export function searchDestinations(can: (permission: string) => boolean, query: string): SearchDestination[] {
    const actions = ACTIONS.filter((a) => can(a.permission)).map(({ permission: _permission, ...rest }): SearchDestination => ({ ...rest, kind: "Acción" }))
    const all = [...actions, ...screens(can)]
    const q = normalize(query)
    if (q === "") return actions
    return [
        ...all.filter((d) => [d.title, ...d.keywords].some((text) => normalize(text).includes(q))),
        ...visibleModules(can).flatMap(innerScreens).filter((d) => [d.title, ...d.keywords].some((text) => startsWord(text, q))),
    ]
}

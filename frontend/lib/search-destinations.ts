import { MODULE_REGISTRY } from "@/lib/module-registry"

/** Un destino de Ctrl K: una pantalla o una acción, no un registro (ADR-0246). */
export interface SearchDestination {
    id: string
    title: string
    /** Lo que aparece a la derecha: «Pantalla» o «Acción». */
    kind: "Pantalla" | "Acción"
    href: string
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

/** Pantallas que la persona puede abrir: cada módulo visible. */
function screens(can: (permission: string) => boolean): SearchDestination[] {
    return Object.values(MODULE_REGISTRY)
        .filter((mod) => !mod.permission || can(mod.permission))
        .map((mod): SearchDestination => ({ id: mod.id, title: mod.label, kind: "Pantalla", href: mod.defaultUrl, icon: mod.iconName, keywords: [mod.headerTitle] }))
}

/**
 * Destinos que coinciden con lo escrito. Con el campo vacío ofrece solo las acciones; con texto, filtra por título y palabras clave sin acentos ni mayúsculas.
 */
export function searchDestinations(can: (permission: string) => boolean, query: string): SearchDestination[] {
    const actions = ACTIONS.filter((a) => can(a.permission)).map(({ permission: _permission, ...rest }): SearchDestination => ({ ...rest, kind: "Acción" }))
    const all = [...actions, ...screens(can)]
    const q = normalize(query)
    if (q === "") return actions
    return all.filter((d) => [d.title, ...d.keywords].some((text) => normalize(text).includes(q)))
}

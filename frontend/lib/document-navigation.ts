import { getEntityMetadata } from "@/lib/entity-registry"
import { hasEntityDrawer } from "@/lib/entity-drawers"

/**
 * Navegación de documentos (ADR-0168): formato del único enlace profundo y ruta de fondo por tipo.
 * Funciones puras; la navegación en sí vive en `useNavigator` y la lectura en `GlobalModalProvider`.
 */

/** Parámetro de URL que abre la pestaña de un registro: `?open={label}:{id}`. */
export const OPEN_PARAM = "open"
/** Vista inicial opcional de la ficha: `&view={vista}`. */
export const VIEW_PARAM = "view"

/** Referencia a un documento para abrirlo. */
export interface NavRef {
    /** Label `app.model`. */
    label: string
    id: number
    /** Título de la pestaña mientras la ficha no conoce su número. */
    display?: string
    /** Vista inicial de la ficha (p. ej. `execution` en un presupuesto); la ficha que no la conoce la ignora. */
    view?: string
}

export interface OpenTarget {
    label: string
    id: number
    view?: string
}

const OPEN_VALUE = /^([a-z_]+\.[a-z_]+):([1-9]\d*)$/

/** `"sales.saleorder:42"` → `{ label, id }`; cualquier otra cosa → `null`. */
export function parseOpenParam(raw: string | null | undefined, view?: string | null): OpenTarget | null {
    const match = OPEN_VALUE.exec(raw ?? "")
    if (!match) return null
    return { label: match[1], id: Number(match[2]), ...(view ? { view } : {}) }
}

export function formatOpenParam(label: string, id: number): string {
    return `${label}:${id}`
}

/** Página de fondo del tipo: su `listUrl` en el registro de entidades, o el inicio si no tiene. */
export function documentHomeUrl(label: string): string {
    return getEntityMetadata(label)?.listUrl || "/"
}

/**
 * Enlace a un documento: la página de fondo con `?open=label:id` (y `&view=` si se pide).
 * Un tipo sin ficha registrada enlaza solo a su página de fondo.
 */
export function documentHref(ref: Pick<NavRef, "label" | "id" | "view">): string {
    const home = documentHomeUrl(ref.label)
    if (!hasEntityDrawer(ref.label)) return home
    const [path, query = ""] = home.split("?")
    const params = new URLSearchParams(query)
    params.set(OPEN_PARAM, formatOpenParam(ref.label, ref.id))
    if (ref.view) params.set(VIEW_PARAM, ref.view)
    // `:` se deja legible: es válido en una query y el enlace se copia y pega.
    return `${path}?${params.toString().replace(/%3A/gi, ":")}`
}

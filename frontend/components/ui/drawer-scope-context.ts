import { createContext } from "react"

/**
 * Ámbito de drawers: los drawers montados dentro de un subárbol heredan `boundary` y clases (p. ej. el
 * panel del POS: se anclan a `body` y su movimiento propio). Un `boundary` explícito en el drawer gana.
 * `DialogContent` lo provee: un drawer abierto desde un modal se ancla a `body`, por encima de él.
 */
export interface DrawerScopeValue {
    boundary?: "screen" | "embedded"
    /** Velo de los drawers del subárbol que no declaran `showOverlay`. */
    showOverlay?: boolean
    className?: string
    /**
     * Drilldown en el mismo lugar: todo drawer del subárbol se dibuja en línea (sin Sheet, velo ni animación
     * propia) ocupando el espacio que le deja el contenedor, con «Volver» siempre visible en su encabezado.
     * Lo usa el POS para que las entidades enlazadas reemplacen el contenido del drawer de ventas.
     */
    inline?: {
        onBack: () => void
        backLabel?: string
        /** Nodos del encabezado del contenedor: si existen, título, subtítulo y acciones se portan ahí y no se dibuja otro encabezado. */
        header?: { title: HTMLElement | null; subtitle: HTMLElement | null; actions: HTMLElement | null }
    }
}

export const DrawerScopeContext = createContext<DrawerScopeValue>({})

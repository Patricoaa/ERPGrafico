"use client"

import { useMemo } from "react"
import { useRouter } from "next/navigation"
import { useGlobalModalActions } from "@/components/providers/GlobalModalProvider"
import { hasEntityDrawer } from "@/lib/entity-drawers"
import { documentHref, type NavRef } from "@/lib/document-navigation"

export type { NavRef } from "@/lib/document-navigation"

export interface GoOptions {
    /** Reemplaza la entrada del historial en vez de agregar una (redirecciones). */
    replace?: boolean
}

export interface Navigator {
    /** Abre el documento como pestaña sobre la página actual; un tipo sin ficha va a su página de fondo. */
    open: (ref: NavRef) => void
    /** Va a la página de fondo del tipo con `?open=label:id`; el proveedor abre la pestaña al llegar. */
    go: (ref: NavRef, options?: GoOptions) => void
    /** Enlace del documento para `<a href>`, ctrl-clic y copiar enlace. */
    hrefFor: (ref: NavRef) => string
}

/**
 * Único punto de apertura de «otro documento» (ADR-0168). Toda superficie que enlaza a un documento
 * (relaciones, celdas `docRef`, buscador, notificaciones) pasa por aquí. `openEntity` queda para abrir
 * registros de la propia página (filas de su colección, «nuevo»).
 */
export function useNavigator(): Navigator {
    const router = useRouter()
    const { openEntity, runGuarded } = useGlobalModalActions()

    return useMemo<Navigator>(() => {
        const go = (ref: NavRef, options?: GoOptions) => {
            const href = documentHref(ref)
            runGuarded(() => (options?.replace ? router.replace(href) : router.push(href)))
        }
        return {
            open: (ref) => {
                if (hasEntityDrawer(ref.label)) {
                    openEntity(ref.label, ref.id, undefined, undefined, { display: ref.display, view: ref.view })
                } else {
                    go(ref)
                }
            },
            go,
            hrefFor: documentHref,
        }
    }, [router, openEntity, runGuarded])
}

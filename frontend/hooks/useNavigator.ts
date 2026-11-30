"use client"

import { useMemo, type MouseEvent } from "react"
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

/** Atributo que marca un enlace de documento: la guarda de salida del proveedor no lo intercepta. */
export const DOCUMENT_LINK_ATTR = "data-document-link"

export interface DocumentLinkProps {
    href: string
    onClick: (event: MouseEvent<HTMLElement>) => void
    [DOCUMENT_LINK_ATTR]: ""
}

/**
 * Props de un enlace real (`<a>`) a un documento: el clic normal abre la pestaña en sitio
 * (`navigator.open`); ctrl/cmd/shift/clic central siguen el `href` como cualquier enlace (nueva
 * pestaña del navegador con `?open`). Detiene la propagación: los enlaces viven dentro de filas clicables.
 */
export function useDocumentLink(): (ref: NavRef) => DocumentLinkProps {
    const { open, hrefFor } = useNavigator()
    return useMemo(() => (ref: NavRef) => ({
        href: hrefFor(ref),
        onClick: (event: MouseEvent<HTMLElement>) => {
            event.stopPropagation()
            if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
            event.preventDefault()
            open(ref)
        },
        [DOCUMENT_LINK_ATTR]: "" as const,
    }), [open, hrefFor])
}

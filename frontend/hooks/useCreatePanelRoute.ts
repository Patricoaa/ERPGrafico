"use client"

import { useCallback, useMemo } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useOptionalGlobalModalActions } from "@/components/providers/GlobalModalProvider"

export interface UseCreatePanelRouteOptions {
    /** Valor de `?modal=` que abre la creación. Default `new` (`new-device`…). */
    createValue?: string
    /** Apertura por estado de la página (botón "Nuevo" que no pasa por la URL). */
    external?: { open?: boolean; onOpenChange?: (open: boolean) => void }
    /** Falso mientras el panel no aplica (p. ej. otra pestaña de la página activa): nunca se abre. */
    enabled?: boolean
}

export interface CreatePanelRoute {
    /** El panel de creación está abierto. */
    open: boolean
    /** Cierra el panel: quita su `?modal=` de la URL y avisa a `external` (con guarda de cambios sin guardar). */
    close: () => void
    /** Props de `EntityPanelTab`: `<EntityPanelTab label="…" {...panel.tab}>`. */
    tab: { id: null; open: boolean; onClose: () => void }
}

/**
 * Panel de **creación** de una página (ADR-0101): `?modal=new` o `external` lo abren. Es la única
 * implementación de "abrir y cerrar la creación" que alimenta a `EntityPanelTab`.
 *
 * No abre registros: eso es `openEntity` (pestaña propia, ADR-0152) y, por enlace, `?open=label:id`
 * (ADR-0168). Una acción sobre un registro (desembolsar, editar en panel de página) es estado de la página.
 */
export function useCreatePanelRoute({
    createValue = "new",
    external,
    enabled = true,
}: UseCreatePanelRouteOptions = {}): CreatePanelRoute {
    const router = useRouter()
    const pathname = usePathname()
    const searchParams = useSearchParams()
    const runGuarded = useOptionalGlobalModalActions()?.runGuarded

    const open = enabled && (searchParams.get("modal") === createValue || !!external?.open)

    const onExternalOpenChange = external?.onOpenChange
    const close = useCallback(() => {
        const run = () => {
            onExternalOpenChange?.(false)
            if (searchParams.get("modal") !== createValue) return
            const params = new URLSearchParams(searchParams.toString())
            params.delete("modal")
            const query = params.toString()
            router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
        }
        if (runGuarded) runGuarded(run)
        else run()
    }, [runGuarded, onExternalOpenChange, searchParams, router, pathname, createValue])

    const tab = useMemo(() => ({ id: null, open, onClose: close }), [open, close])
    return { open, close, tab }
}

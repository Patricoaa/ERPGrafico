"use client"

import { useContext } from "react"
import { createPortal } from "react-dom"
import { DrawerScopeContext } from "./drawer-scope-context"
import { RouteLoading } from "./route-loading"

/**
 * Espera de una ficha que aún no tiene su código o su registro (ADR-0247): neutra, porque la forma la conoce
 * la ficha. Va donde aparecerá el panel: las fichas se montan en la raíz de la app, y en el flujo de la página
 * quedaría debajo de todo. Dentro de un panel en línea (POS) ocupa su sitio.
 */
export function RecordLoading({ label }: { label: string }) {
    const { inline } = useContext(DrawerScopeContext)
    const loading = <RouteLoading label={`Cargando ${label}`} />
    if (inline) return loading
    if (typeof document === "undefined") return null

    const container = document.getElementById("main-content") ?? document.getElementById("module-sheets-portal-container") ?? document.body
    return createPortal(<div className="pointer-events-none absolute inset-0 z-50 flex">{loading}</div>, container)
}

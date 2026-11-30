"use client"

import { Button } from "@/components/ui/button"
import { useDocumentLink } from "@/hooks/useNavigator"
import { documentRefTarget, isNavigable } from "@/lib/document-navigation"
import { cn } from "@/lib/utils"

/**
 * Enlace a la ficha de otro documento o entidad (ADR-0083, ADR-0168). Es un `<a href>` real:
 * el clic abre la pestaña sobre la página actual (`useNavigator().open`) y ctrl/cmd-clic abre el
 * enlace `?open=label:id` en otra pestaña del navegador. `mono` para códigos de documento; texto
 * normal para nombres (producto, contacto).
 *
 * Dos formas de uso:
 * - `documentRef={l.stock_move_document}` — el `DocumentRef` del backend (ADR-0080). Forma preferida.
 * - `label`/`id`/`display` — cuando no hay un DocumentRef a mano.
 *
 * Un tipo que la app no sabe abrir se muestra como texto.
 */
export function DocumentRefLink({ documentRef, label, id, display, mono = true, className }: {
    /** DocumentRef del backend (payload `Record<string, unknown>`). ADR-0080. */
    documentRef?: unknown
    label?: string
    id?: number
    display?: string
    mono?: boolean
    className?: string
}) {
    const linkTo = useDocumentLink()

    const target = documentRefTarget(documentRef)
        ?? (label && id != null && display ? { label, id, display } : null)
    if (!target) return null

    if (!isNavigable(target.label)) {
        return <span className={cn("text-xs font-medium", mono && "font-mono", className)}>{target.display}</span>
    }

    return (
        <Button
            asChild
            variant="link"
            size="sm"
            className={cn("h-auto p-0 text-left text-xs font-medium whitespace-normal cursor-pointer", mono && "font-mono", className)}
        >
            <a {...linkTo(target)}>{target.display}</a>
        </Button>
    )
}

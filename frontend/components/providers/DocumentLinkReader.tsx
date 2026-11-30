"use client"

import { useEffect, useRef } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { OPEN_PARAM, VIEW_PARAM, parseOpenParam, type OpenTarget } from "@/lib/document-navigation"

/**
 * Único lector del enlace profundo `?open=label:id[&view=]` (ADR-0168). Lo monta `GlobalModalProvider`
 * bajo `Suspense` (usa `useSearchParams` en el layout raíz). Abre la pestaña una vez y limpia la URL.
 *
 * Corre después del reinicio de pestañas por cambio de ruta: el reinicio ocurre al renderizar la ruta
 * nueva y este efecto, tras confirmarla.
 */
export function DocumentLinkReader({ onOpen }: { onOpen: (target: OpenTarget | null, raw: string) => void }) {
    const router = useRouter()
    const pathname = usePathname()
    const searchParams = useSearchParams()
    const handled = useRef<string | null>(null)

    const raw = searchParams.get(OPEN_PARAM)
    const view = searchParams.get(VIEW_PARAM)

    useEffect(() => {
        if (raw === null) {
            handled.current = null
            return
        }
        const signature = `${pathname}?${raw}&${view ?? ""}`
        if (handled.current === signature) return
        handled.current = signature

        onOpen(parseOpenParam(raw, view), raw)

        const params = new URLSearchParams(searchParams.toString())
        params.delete(OPEN_PARAM)
        params.delete(VIEW_PARAM)
        const query = params.toString()
        router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
    }, [raw, view, pathname, searchParams, router, onOpen])

    return null
}

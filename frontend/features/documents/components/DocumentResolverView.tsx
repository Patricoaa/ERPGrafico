"use client"

import { useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import { FileQuestion, Lock } from "lucide-react"
import { EmptyState, SkeletonShell } from "@/components/shared"
import { useNavigator } from "@/hooks/useNavigator"
import { getErrorMessage } from "@/lib/errors"
import { useDocumentRef } from "../hooks/useDocumentRef"

const RESOLVER_PREFIX = "/d/"

interface DocumentResolverViewProps {
    label: string
    id: number
}

/**
 * Resolvedor `/d/{label}/{id}` — transición de ADR-0168 (se elimina con el resto de URLs de documento
 * del backend). Ya no abre la ficha sobre su propia página: lleva a la página de fondo del tipo con
 * `?open=label:id` y el proveedor abre la pestaña. Si el backend aún declara otra URL canónica, va a ella.
 */
export function DocumentResolverView({ label, id }: DocumentResolverViewProps) {
    const router = useRouter()
    const { go } = useNavigator()
    const { data: ref, isLoading, error } = useDocumentRef(label, id)
    const redirected = useRef(false)

    const usable = !!ref && ref.exists && ref.accessible
    const canonicalUrl = usable && ref.url && !ref.url.startsWith(RESOLVER_PREFIX) ? ref.url : null

    useEffect(() => {
        if (!usable || redirected.current) return
        redirected.current = true
        if (canonicalUrl) router.replace(canonicalUrl)
        else go({ label, id }, { replace: true })
    }, [usable, canonicalUrl, label, id, go, router])

    if (isLoading || usable) {
        return <SkeletonShell isLoading ariaLabel="Abriendo documento" />
    }

    if (ref?.exists && !ref.accessible) {
        return <EmptyState icon={Lock} title="No tienes permiso para ver este documento" />
    }

    return (
        <EmptyState
            icon={FileQuestion}
            title="No se pudo abrir el documento"
            description={error ? getErrorMessage(error) : "El documento no existe o fue eliminado."}
        />
    )
}

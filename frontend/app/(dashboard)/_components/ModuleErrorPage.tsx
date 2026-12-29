"use client"

import { useEffect } from "react"
import { ErrorPage } from "@/components/shared"

/** Lo que Next entrega a cada `error.tsx`. */
export interface ModuleErrorProps {
    error: Error & { digest?: string }
    reset: () => void
}

/** Pantalla de error de un módulo: registra el error y permite reintentar. */
export function ModuleErrorPage({ title, error, reset }: ModuleErrorProps & { title: string }) {
    useEffect(() => {
        console.error(error)
    }, [error])

    return (
        <ErrorPage
            title={title}
            description="No se pudo cargar el contenido de esta sección."
            error={error}
            onReset={reset}
        />
    )
}

"use client"

import { AlertTriangle } from "lucide-react"
import { EmptyState } from "@/components/shared"
import { Button } from "@/components/ui/button"
import { loadErrorCopy } from "@/lib/errors"

/** Primera carga fallida de un panel de análisis. Un fallo no se muestra como «sin datos» (ADR-0247). */
export function AnalysisErrorView({ error, onRetry }: { error: unknown; onRetry: () => void }) {
    const { description, retry } = loadErrorCopy(error)
    return (
        <EmptyState
            icon={AlertTriangle}
            title="No pudimos cargar el análisis"
            description={description}
            variant="compact"
            action={retry ? <Button variant="outline" size="sm" onClick={onRetry}>Reintentar</Button> : undefined}
        />
    )
}

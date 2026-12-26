"use client"

import { useEffect, useState } from "react"
import { WifiOff } from "lucide-react"
import { EmptyState } from "@/components/shared"
import { Button } from "@/components/ui/button"

const AUTO_RETRY_MS = 15_000

/** La sesión no se pudo comprobar por un fallo pasajero: se espera y se reintenta, sin mandar al login. */
export function ConnectionErrorScreen({ onRetry }: { onRetry: () => Promise<void> }) {
    const [retrying, setRetrying] = useState(false)

    useEffect(() => {
        const timer = setInterval(() => void onRetry(), AUTO_RETRY_MS)
        return () => clearInterval(timer)
    }, [onRetry])

    const retry = async () => {
        setRetrying(true)
        await onRetry()
        setRetrying(false)
    }

    return (
        <main className="flex h-screen items-center justify-center bg-background">
            <EmptyState
                icon={WifiOff}
                title="No pudimos conectar con el servidor"
                description="Tu sesión sigue abierta. Volveremos a intentarlo en unos segundos."
                action={<Button variant="outline" onClick={() => void retry()} disabled={retrying}>Reintentar</Button>}
            />
        </main>
    )
}

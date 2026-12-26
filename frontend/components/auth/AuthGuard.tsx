"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@/contexts/AuthContext"
import { ConnectionErrorScreen } from "./ConnectionErrorScreen"

/**
 * AuthGuard protects private routes by redirecting unauthenticated users to the login page.
 */
export default function AuthGuard({ children }: { children: React.ReactNode }) {
    const router = useRouter()
    const { isAuthenticated, isLoading, connectionError, retrySession } = useAuth()

    useEffect(() => {
        if (!isLoading && !isAuthenticated && !connectionError) {
            router.push("/login")
        }
    }, [isLoading, isAuthenticated, connectionError, router])

    if (isLoading) {
        return (
            // Neutro: aquí aún no se sabe qué página viene, así que no se imita ninguna (ADR-0247).
            <div role="status" className="h-screen bg-background">
                <span className="sr-only">Cargando sesión</span>
            </div>
        )
    }

    if (!isAuthenticated && connectionError && retrySession) {
        return <ConnectionErrorScreen onRetry={retrySession} />
    }

    if (!isAuthenticated) {
        return null
    }

    return <>{children}</>
}

"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { getHomeUrl } from "@/lib/module-registry"
import { useAuth } from "@/contexts/AuthContext"
import { Skeleton } from "@/components/shared"

/**
 * Ruta raíz. Redirige a la pantalla de inicio que corresponde a los permisos del usuario.
 */
export default function DashboardPage() {
    const router = useRouter()
    const { user, can } = useAuth()

    useEffect(() => {
        if (!user) return
        router.replace(getHomeUrl(can) ?? "/403")
    }, [user, can, router])

    return (
        <div className="flex h-full items-center justify-center p-8">
            <div className="flex flex-col items-center gap-4">
                <Skeleton className="h-12 w-12 rounded-md" />
                <Skeleton className="h-4 w-32" />
            </div>
        </div>
    )
}

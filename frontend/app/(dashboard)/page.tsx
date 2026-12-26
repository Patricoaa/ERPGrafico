"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { getHomeUrl } from "@/lib/module-registry"
import { useAuth } from "@/contexts/AuthContext"
import { RouteLoading } from "@/components/shared"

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

    return <RouteLoading />
}

"use client"
import { useAuth } from "@/contexts/AuthContext"
import { useRouter } from "next/navigation"
import { useEffect } from "react"
import type React from "react"

interface ModuleGuardProps {
    permission: string | null
    children: React.ReactNode
}

export function ModuleGuard({ permission, children }: ModuleGuardProps) {
    const { can, isLoading } = useAuth()
    const router = useRouter()

    const isDenied = !isLoading && !!permission && !can(permission)

    useEffect(() => {
        if (isDenied) router.replace("/403")
    }, [isDenied, router])

    // Sin acceso no se montan los hijos: pedirían datos que el servidor rechaza.
    if (isLoading || isDenied) return null
    return <>{children}</>
}

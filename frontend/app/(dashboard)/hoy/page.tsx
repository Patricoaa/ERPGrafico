"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@/contexts/AuthContext"
import { TodayView } from "@/features/today"
import { todayBlocks } from "@/lib/today-blocks"
import { getHomeUrl } from "@/lib/module-registry"

/** Sin ningún bloque de trabajo no hay «Hoy»: se vuelve a la regla de ADR-0242. */
export default function TodayPage() {
    const router = useRouter()
    const { user, can } = useAuth()
    const hasBlocks = todayBlocks(can).length > 0

    useEffect(() => {
        if (user && !hasBlocks) router.replace(getHomeUrl(can) ?? "/403")
    }, [user, hasBlocks, can, router])

    return hasBlocks ? <TodayView /> : null
}

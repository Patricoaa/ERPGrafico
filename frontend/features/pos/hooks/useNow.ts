"use client"

import { useEffect, useState } from "react"
import { businessNow } from "@/lib/business-date"

/** Fecha y hora actuales, refrescadas cada `intervalMs` (reloj en vivo). */
export function useNow(intervalMs = 1000): Date {
    const [now, setNow] = useState(() => businessNow())

    useEffect(() => {
        const id = setInterval(() => setNow(businessNow()), intervalMs)
        return () => clearInterval(id)
    }, [intervalMs])

    return now
}

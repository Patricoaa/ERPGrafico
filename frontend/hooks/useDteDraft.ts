'use client'

import { useMemo, useState, type SetStateAction } from 'react'

/**
 * Datos del documento de una venta o compra. Mientras nadie elija una fecha vale la del servidor,
 * aunque llegue después de abrir; la elegida no se pisa si el servidor informa otra.
 */
export function useDteDraft<T extends { date: string }>(initial: T, serverDate: string) {
    // Fecha nula: nadie la ha elegido.
    const [draft, setDraft] = useState<{ data: T; date: string | null }>({ data: initial, date: initial.date || null })
    const dteData = useMemo<T>(() => ({ ...draft.data, date: draft.date ?? serverDate }), [draft, serverDate])

    const setDteData = (value: SetStateAction<T>) => setDraft((prev) => {
        const current: T = { ...prev.data, date: prev.date ?? serverDate }
        const next = typeof value === 'function' ? value(current) : value
        return { data: next, date: next.date === current.date ? prev.date : next.date }
    })

    return [dteData, setDteData] as const
}

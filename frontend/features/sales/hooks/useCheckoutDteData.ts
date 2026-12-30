'use client'

import { useMemo, useState, type SetStateAction } from 'react'
import type { CheckoutDTEData } from '../types'

/** `date` nula: nadie ha elegido fecha y vale la del servidor. */
type DteDraft = Omit<CheckoutDTEData, 'date'> & { date: string | null }

const EMPTY: DteDraft = { type: 'BOLETA', number: '', date: null, attachment: null, isPending: false }

/**
 * Documento de la venta. Mientras nadie elija una fecha vale la del servidor, aunque llegue después
 * de abrir; la elegida no se pisa si el servidor informa otra.
 */
export function useCheckoutDteData(initial: CheckoutDTEData | undefined, serverDate: string) {
    const [draft, setDraft] = useState<DteDraft>(initial ? { ...initial, date: initial.date || null } : EMPTY)
    const dteData = useMemo<CheckoutDTEData>(() => ({ ...draft, date: draft.date ?? serverDate }), [draft, serverDate])

    const setDteData = (value: SetStateAction<CheckoutDTEData>) => setDraft((prev) => {
        const current = { ...prev, date: prev.date ?? serverDate }
        const next = typeof value === 'function' ? value(current) : value
        return { ...next, date: next.date === current.date ? prev.date : next.date }
    })

    return [dteData, setDteData] as const
}

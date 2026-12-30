"use client"

import { useEffect, useEffectEvent } from "react"

const AUTOSAVE_DELAY_MS = 2000

interface UseDraftAutosaveOptions {
    session: { id?: number } | null | undefined
    items: readonly unknown[]
    customerId: number | null
    /** Descuento global de la venta. */
    discount: number
    wizardState: { isLoading?: boolean } | null
    loading: boolean
    /** Cambios sin confirmar: el carrito puede traer un precio provisional o una cantidad que se rechace. */
    updating?: boolean
    /** Guardado vigente al vencer el plazo; cambiar solo esta función no reprograma. */
    save: () => unknown
}

/** Autoguardado del borrador: espera a que carrito, cliente, descuento y wizard dejen de cambiar. */
export function useDraftAutosave({ session, items, customerId, discount, wizardState, loading, updating = false, save }: UseDraftAutosaveOptions) {
    const saveLatest = useEffectEvent(() => save())

    useEffect(() => {
        if (!session?.id || items.length === 0 || loading || updating || wizardState?.isLoading) return
        const timer = setTimeout(() => saveLatest(), AUTOSAVE_DELAY_MS)
        return () => clearTimeout(timer)
    }, [items, customerId, discount, wizardState, session, loading, updating])
}

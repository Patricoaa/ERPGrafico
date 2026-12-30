"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { showApiError } from "@/lib/errors"
import { usePOS } from "../contexts/POSProvider"
import type { CartItem } from "../types"
import * as CartUtils from "../utils/cart-utils"
import type { EffectivePrice } from "../utils/effectivePrice"

/** Cantidad pedida para una línea que ya se ve en el carrito y el servidor aún no confirma. */
interface PendingChange {
    cartItemId: string
    qty: number
}

/** Respuesta del servidor a un carrito: el precio de cada línea consultada, o por qué no se acepta. */
export type CartCheck =
    | { ok: true; prices: Map<string, EffectivePrice> }
    | { ok: false; report: () => void }

interface UseCartSyncOptions {
    /**
     * Valida el carrito completo y trae el precio de las líneas de `priced`. Con `onlyLowers` el stock no
     * cuenta: con dos líneas excedidas, comprobarlo impediría corregir cualquiera de las dos.
     */
    checkCart: (cart: CartItem[], priced: ReadonlySet<string>, onlyLowers: boolean) => Promise<CartCheck>
    taxRate: number
}

/**
 * Carrito optimista (ADR-0274): un cambio de cantidad se ve al instante y se confirma en segundo plano.
 *
 * Los cambios hechos mientras hay una petición en curso viajan juntos en la siguiente. Si el servidor
 * rechaza un lote, se prueba con menos cambios hasta aislar el que no se puede: la línea vuelve a su
 * última cantidad confirmada, o se quita si era nueva. `isSyncing` bloquea el cobro mientras tanto.
 */
export function useCartSync({ checkCart, taxRate }: UseCartSyncOptions) {
    const { getItems, updateItem, removeItem } = usePOS()
    const [activity, setActivity] = useState(0)

    const changesRef = useRef<PendingChange[]>([])
    /**
     * Líneas con cambios pendientes: última cantidad aceptada (0 si es nueva) y el precio que les puso
     * el carrito. Si ya no coincide, alguien lo editó a mano y la respuesta no lo pisa.
     */
    const confirmedRef = useRef(new Map<string, { qty: number; gross: number }>())
    const drainRef = useRef<Promise<void> | null>(null)
    const exclusiveRef = useRef<Promise<void> | null>(null)

    const checkCartRef = useRef(checkCart)
    useEffect(() => { checkCartRef.current = checkCart })

    const track = useCallback(async (work: () => Promise<void>) => {
        setActivity(n => n + 1)
        try {
            await work()
        } finally {
            setActivity(n => n - 1)
        }
    }, [])

    const setLine = useCallback((line: CartItem, qty: number, net: number, gross: number) => {
        updateItem(line.cartItemId, CartUtils.updateCartItemQuantity(line, qty, net, gross, taxRate))
    }, [updateItem, taxRate])

    const verify = useCallback((batch: PendingChange[]) => {
        const target = new Map(batch.map(c => [c.cartItemId, c.qty]))
        const cart = getItems().flatMap(line => {
            const qty = target.get(line.cartItemId) ?? confirmedRef.current.get(line.cartItemId)?.qty ?? line.qty
            return qty > 0 ? [{ ...line, qty }] : []
        })
        const onlyLowers = batch.every(c => c.qty <= (confirmedRef.current.get(c.cartItemId)?.qty ?? 0))
        return checkCartRef.current(cart, new Set(target.keys()), onlyLowers).catch((error: unknown): CartCheck => (
            { ok: false, report: () => { showApiError(error, "No se pudo comprobar el carrito.") } }
        ))
    }, [getItems])

    /** Olvida la cantidad confirmada de las líneas que ya no tienen cambios pendientes. */
    const forgetSettled = useCallback(() => {
        const pending = new Set(changesRef.current.map(c => c.cartItemId))
        for (const id of [...confirmedRef.current.keys()]) if (!pending.has(id)) confirmedRef.current.delete(id)
    }, [])

    const accept = useCallback((batch: PendingChange[], prices: Map<string, EffectivePrice>) => {
        const previous = new Map(confirmedRef.current)
        for (const { cartItemId, qty } of batch) {
            confirmedRef.current.set(cartItemId, { qty, gross: previous.get(cartItemId)?.gross ?? 0 })
        }
        changesRef.current = changesRef.current.filter(c => !batch.includes(c))

        for (const [id, price] of prices) {
            const line = getItems().find(i => i.cartItemId === id)
            const entry = confirmedRef.current.get(id)
            if (!line || !entry || line.unit_price_gross !== entry.gross) continue
            if (price.kind === "fixed") {
                entry.gross = price.gross
                if (price.gross !== line.unit_price_gross || price.net !== line.unit_price_net) setLine(line, line.qty, price.net, price.gross)
            } else if (line.price_mode !== "OPEN" && previous.get(id)?.qty === 0) {
                // El catálogo no sabía que el precio es abierto: el provisional no vale.
                updateItem(id, { ...CartUtils.updateCartItemQuantity(line, line.qty, 0, 0, taxRate), price_mode: "OPEN" })
                toast.info(`Ingrese el precio de ${line.name}`)
            }
        }
        forgetSettled()
    }, [getItems, setLine, updateItem, taxRate, forgetSettled])

    const reject = useCallback((change: PendingChange, report: () => void) => {
        // Línea quitada, o cantidad reemplazada por otra más nueva, mientras se consultaba: nada que avisar.
        const line = getItems().find(i => i.cartItemId === change.cartItemId)
        if (!line || !changesRef.current.includes(change)) return
        changesRef.current = changesRef.current.filter(c => c.cartItemId !== change.cartItemId || c.qty < change.qty)
        report()
        if (changesRef.current.some(c => c.cartItemId === change.cartItemId)) return

        const confirmed = confirmedRef.current.get(change.cartItemId)?.qty ?? 0
        if (confirmed > 0) setLine(line, confirmed, line.unit_price_net, line.unit_price_gross)
        else removeItem(change.cartItemId)
        forgetSettled()
    }, [getItems, removeItem, setLine, forgetSettled])

    /** Confirma todo lo pendiente; las llamadas simultáneas comparten el mismo ciclo. */
    const drain = useCallback((): Promise<void> => {
        drainRef.current ??= track(async () => {
            await Promise.resolve() // junta los cambios del mismo instante
            let size = Infinity
            for (;;) {
                const inCart = new Set(getItems().map(i => i.cartItemId))
                changesRef.current = changesRef.current.filter(c => inCart.has(c.cartItemId))
                const batch = changesRef.current.slice(0, size)
                if (batch.length === 0) break

                const result = await verify(batch)
                if (result.ok) accept(batch, result.prices)
                else if (batch.length === 1) reject(batch[0], result.report)
                size = !result.ok && batch.length > 1 ? Math.floor(batch.length / 2) : Infinity
            }
            forgetSettled()
            drainRef.current = null
        })
        return drainRef.current
    }, [track, getItems, verify, accept, reject, forgetSettled])

    /** Espera a que termine un cambio de unidad o de variante, si lo hay. */
    const whenFree = useCallback(async () => {
        while (exclusiveRef.current) await exclusiveRef.current
    }, [])

    /** Registra un cambio ya visible en el carrito. `previousQty` es 0 si la línea es nueva. */
    const push = useCallback((change: PendingChange, previousQty: number, { supersede = false } = {}): Promise<void> => {
        const { cartItemId } = change
        confirmedRef.current.set(cartItemId, {
            qty: confirmedRef.current.get(cartItemId)?.qty ?? previousQty,
            gross: getItems().find(i => i.cartItemId === cartItemId)?.unit_price_gross ?? 0,
        })
        if (supersede) changesRef.current = changesRef.current.filter(c => c.cartItemId !== cartItemId)
        changesRef.current = [...changesRef.current, change]
        return drain()
    }, [getItems, drain])

    /** Un cambio que necesita la respuesta del servidor antes de verse: va solo y con el carrito confirmado. */
    const exclusive = useCallback((change: () => Promise<void>): Promise<void> => {
        const previous = exclusiveRef.current ?? Promise.resolve()
        const run = track(async () => {
            await previous
            await drain()
            await change()
        })
        const settled: Promise<void> = run.catch(() => undefined).then(() => {
            if (exclusiveRef.current === settled) exclusiveRef.current = null
        })
        exclusiveRef.current = settled
        return run
    }, [track, drain])

    /** Última cantidad aceptada de una línea con cambios pendientes; `undefined` si no los tiene. */
    const confirmedQty = useCallback((cartItemId: string) => confirmedRef.current.get(cartItemId)?.qty, [])

    return { isSyncing: activity > 0, push, exclusive, whenFree, confirmedQty }
}

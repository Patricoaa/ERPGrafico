"use client"

import { useCallback } from "react"
import { SCAN_PREFIX, parseDocumentScan } from "@/lib/document-scan"
import { posApi } from "../api/posApi"

export type PosScanResult =
    | { kind: "order"; id: number }
    | { kind: "error"; message: string }
    | { kind: "not-document" }

/**
 * Resuelve lo que el lector escribió en el buscador del POS: una OV (o la OV de una OT) se abre en el
 * modal de órdenes; cualquier texto que no sea un código `ERP…` sigue como búsqueda de producto.
 */
export function usePosDocumentScan(): { resolveScan(text: string): Promise<PosScanResult> } {
    const resolveScan = useCallback(async (text: string): Promise<PosScanResult> => {
        const target = parseDocumentScan(text)
        if (!target) {
            return text.trim().toUpperCase().startsWith(SCAN_PREFIX) && /^[A-Z]+\d+$/.test(text.trim().toUpperCase())
                ? { kind: "error", message: "Este documento no se abre en el POS" }
                : { kind: "not-document" }
        }
        if (target.label === "sales.saleorder") return { kind: "order", id: target.id }
        if (target.label === "production.workorder") {
            try {
                const orderId = await posApi.getWorkOrderSaleOrderId(target.id)
                return orderId
                    ? { kind: "order", id: orderId }
                    : { kind: "error", message: "La OT no tiene una orden de venta asociada" }
            } catch {
                return { kind: "error", message: "No se encontró la OT" }
            }
        }
        return { kind: "error", message: "Este documento no se abre en el POS" }
    }, [])
    return { resolveScan }
}

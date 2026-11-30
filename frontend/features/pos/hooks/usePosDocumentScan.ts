"use client"

import { useCallback, useRef } from "react"
import { parseDocumentScan } from "@/lib/document-scan"
import { errorStatus } from "@/lib/errors"
import { posApi } from "../api/posApi"

export type PosScanResult =
    | { kind: "order"; id: number }
    | { kind: "error"; message: string }
    | { kind: "not-document" }

export interface PosScanHandlers {
    onOrder(id: number): void
    onError(message: string): void
}

/**
 * Resuelve lo que el lector escribió en el buscador del POS: una OV (o la OV de una OT) se abre en el
 * modal de órdenes; todo lo que no sea un código de documento registrado sigue como búsqueda de producto
 * (un código de producto con forma `ERP…` no se pierde).
 */
export function usePosDocumentScan(): {
    resolveScan(text: string): Promise<PosScanResult>
    handleScanEnter(raw: string, handlers: PosScanHandlers): Promise<boolean>
} {
    const resolveScan = useCallback(async (text: string): Promise<PosScanResult> => {
        const target = parseDocumentScan(text)
        if (!target) return { kind: "not-document" }
        if (target.label === "sales.saleorder") return { kind: "order", id: target.id }
        if (target.label === "production.workorder") {
            try {
                const orderId = await posApi.getWorkOrderSaleOrderId(target.id)
                return orderId
                    ? { kind: "order", id: orderId }
                    : { kind: "error", message: "La OT no tiene una orden de venta asociada" }
            } catch (err) {
                return errorStatus(err) === 403
                    ? { kind: "error", message: "No tienes permiso para ver órdenes de trabajo" }
                    : { kind: "error", message: "No se encontró la OT" }
            }
        }
        return { kind: "error", message: "Este documento no se abre en el POS" }
    }, [])

    // Un escaneo de OT consulta el servidor: mientras tanto, otro Enter se ignora (no abre dos veces).
    const resolving = useRef(false)

    /** Devuelve `true` si el texto era un escaneo de documento (ya atendido o ignorado); `false` → búsqueda de producto. */
    const handleScanEnter = useCallback(async (raw: string, handlers: PosScanHandlers): Promise<boolean> => {
        if (resolving.current) return true
        resolving.current = true
        try {
            const scan = await resolveScan(raw)
            if (scan.kind === "order") handlers.onOrder(scan.id)
            else if (scan.kind === "error") handlers.onError(scan.message)
            return scan.kind !== "not-document"
        } finally {
            resolving.current = false
        }
    }, [resolveScan])

    return { resolveScan, handleScanEnter }
}

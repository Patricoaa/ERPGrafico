import { beforeEach, describe, expect, it, vi } from "vitest"
import { renderHook } from "@testing-library/react"

// Implementación intercambiable sin vi.fn: con vi.fn hoisted, vitest 5 reportaba el rechazo
// del caso «OT no encontrada» como error no manejado aunque el hook lo captura.
const api = vi.hoisted(() => ({
    calls: [] as number[],
    impl: async (_id: number): Promise<number | null> => null,
}))
vi.mock("../../api/posApi", () => ({
    posApi: {
        getWorkOrderSaleOrderId: (id: number) => {
            api.calls.push(id)
            return api.impl(id)
        },
    },
}))

import { usePosDocumentScan } from "../usePosDocumentScan"

function resolve(text: string) {
    const { result } = renderHook(() => usePosDocumentScan())
    return result.current.resolveScan(text)
}

describe("usePosDocumentScan", () => {
    beforeEach(() => {
        api.calls = []
        api.impl = async () => null
    })

    it("un código de barras de producto no es un documento", async () => {
        await expect(resolve("7801234567890")).resolves.toEqual({ kind: "not-document" })
        await expect(resolve("ABC123")).resolves.toEqual({ kind: "not-document" })
    })

    it("una OV abre esa OV", async () => {
        await expect(resolve("ERPOV42")).resolves.toEqual({ kind: "order", id: 42 })
    })

    it("una OT abre su OV", async () => {
        api.impl = async () => 42
        await expect(resolve("ERPOT7")).resolves.toEqual({ kind: "order", id: 42 })
        expect(api.calls).toEqual([7])
    })

    it("una OT sin OV es un error", async () => {
        await expect(resolve("ERPOT7")).resolves.toEqual({ kind: "error", message: "La OT no tiene una orden de venta asociada" })
    })

    it("una OT que no se puede leer es un error", async () => {
        api.impl = async () => {
            throw new Error("404")
        }
        await expect(resolve("ERPOT7")).resolves.toEqual({ kind: "error", message: "No se encontró la OT" })
    })

    it("un código ERP no reconocido es un error, no una búsqueda de producto", async () => {
        await expect(resolve("ERPXX9")).resolves.toEqual({ kind: "error", message: "Este documento no se abre en el POS" })
    })
})

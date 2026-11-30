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

    it("una OT sin permiso de lectura avisa el permiso, no que no existe", async () => {
        api.impl = async () => {
            throw Object.assign(new Error("403"), { response: { status: 403 } })
        }
        await expect(resolve("ERPOT7")).resolves.toEqual({ kind: "error", message: "No tienes permiso para ver órdenes de trabajo" })
    })

    it("una OT que no se puede leer es un error", async () => {
        api.impl = async () => {
            throw new Error("404")
        }
        await expect(resolve("ERPOT7")).resolves.toEqual({ kind: "error", message: "No se encontró la OT" })
    })

    it("un código con forma ERP pero sin tipo registrado sigue como búsqueda de producto", async () => {
        await expect(resolve("ERPXX9")).resolves.toEqual({ kind: "not-document" })
        await expect(resolve("ERPX123")).resolves.toEqual({ kind: "not-document" })
    })
})

describe("handleScanEnter", () => {
    beforeEach(() => {
        api.calls = []
        api.impl = async () => null
    })

    function setup() {
        const { result } = renderHook(() => usePosDocumentScan())
        const onOrder = vi.fn()
        const onError = vi.fn()
        return { handle: (raw: string) => result.current.handleScanEnter(raw, { onOrder, onError }), onOrder, onError }
    }

    it("un código de producto no se maneja como escaneo (sigue a la búsqueda de productos)", async () => {
        const { handle, onOrder, onError } = setup()
        await expect(handle("7801234567890")).resolves.toBe(false)
        expect(onOrder).not.toHaveBeenCalled()
        expect(onError).not.toHaveBeenCalled()
    })

    it("una OV escaneada abre esa orden", async () => {
        const { handle, onOrder, onError } = setup()
        await expect(handle("ERPOV42")).resolves.toBe(true)
        expect(onOrder).toHaveBeenCalledWith(42)
        expect(onError).not.toHaveBeenCalled()
    })

    it("una OT sin OV solo informa el error", async () => {
        const { handle, onOrder, onError } = setup()
        await expect(handle("ERPOT7")).resolves.toBe(true)
        expect(onError).toHaveBeenCalledWith("La OT no tiene una orden de venta asociada")
        expect(onOrder).not.toHaveBeenCalled()
    })

    it("ignora un segundo escaneo mientras el primero sigue consultando", async () => {
        let release: (v: number | null) => void = () => {}
        api.impl = () => new Promise<number | null>((r) => { release = r })
        const { handle, onOrder } = setup()
        const first = handle("ERPOT7")
        await expect(handle("ERPOT7")).resolves.toBe(true)
        release(42)
        await expect(first).resolves.toBe(true)
        expect(api.calls).toEqual([7])
        expect(onOrder).toHaveBeenCalledTimes(1)
        expect(onOrder).toHaveBeenCalledWith(42)
    })
})

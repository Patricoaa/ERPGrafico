import { renderHook, act } from "@testing-library/react"
import { describe, it, expect, vi } from "vitest"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import React from "react"
import { useTerminalDevices, useTerminalProviders } from "../useTerminalProviders"

vi.mock("@/lib/api", () => ({ default: {
    get: vi.fn(async () => ({ data: [] })), post: vi.fn(async () => ({ data: {} })),
    patch: vi.fn(async () => ({ data: {} })), put: vi.fn(async () => ({ data: {} })), delete: vi.fn(async () => ({})),
} }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/features/realtime", () => ({ useRealtime: () => ({ markLocalMutation: vi.fn() }) }))

const setup = () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    client.setQueryData(["/treasury/terminal-providers", "1"], { id: 1 })
    client.setQueryData(["/treasury/terminal-devices", "2"], { id: 2 })
    const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    return { client, wrapper }
}

describe("terminales — detalle del drawer (ADR-0170)", () => {
    it("actualizar un proveedor invalida su detalle por id", async () => {
        const { client, wrapper } = setup()
        const { result } = renderHook(() => useTerminalProviders(), { wrapper })
        await act(async () => { await result.current.updateProvider({ id: 1, data: { name: "TUU" } }) })
        expect(client.getQueryState(["/treasury/terminal-providers", "1"])?.isInvalidated).toBe(true)
    })
    it("actualizar un terminal invalida su detalle por id", async () => {
        const { client, wrapper } = setup()
        const { result } = renderHook(() => useTerminalDevices(), { wrapper })
        await act(async () => { await result.current.updateDevice({ id: 2, data: { name: "Caja" } }) })
        expect(client.getQueryState(["/treasury/terminal-devices", "2"])?.isInvalidated).toBe(true)
    })
    it("eliminar un terminal no vuelve a pedir su detalle borrado (daría 404 «No encontrado»)", async () => {
        const { client, wrapper } = setup()
        client.setQueryData(["/treasury/terminal-devices", "3"], { id: 3 })
        const { result } = renderHook(() => useTerminalDevices(), { wrapper })
        await act(async () => { await result.current.deleteDevice(2) })
        expect(client.getQueryState(["/treasury/terminal-devices", "2"])?.isInvalidated).toBe(false)
        expect(client.getQueryState(["/treasury/terminal-devices", "3"])?.isInvalidated).toBe(true)
    })
})

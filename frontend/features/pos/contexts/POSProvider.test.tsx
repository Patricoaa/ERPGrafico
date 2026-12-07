import { describe, expect, it, vi } from "vitest"
import { act, renderHook } from "@testing-library/react"
import type { ReactNode } from "react"
import { POSProvider, usePOS } from "./POSProvider"

let resolveDefault: (c: { id: number; name: string }) => void = () => {}

vi.mock("@/hooks/useVatRate", () => ({ useVatRate: () => ({ rate: 19 }) }))
vi.mock("../api/posApi", () => ({
    posApi: {
        getDefaultCustomer: () => new Promise((resolve) => { resolveDefault = resolve }),
        getContact: async (id: number) => ({ id, name: `Cliente ${id}` }),
    },
}))

const wrapper = ({ children }: { children: ReactNode }) => <POSProvider>{children}</POSProvider>

describe("POSProvider · cliente por defecto", () => {
    it("no pisa el cliente elegido mientras la consulta seguía en vuelo", async () => {
        const { result } = renderHook(() => usePOS(), { wrapper })
        act(() => result.current.setSelectedCustomerId(9))

        await act(async () => { resolveDefault({ id: 1, name: "Por defecto" }) })

        expect(result.current.defaultCustomerId).toBe(1)
        expect(result.current.selectedCustomerId).toBe(9)
    })

    it("lo selecciona cuando no hay ninguno", async () => {
        const { result } = renderHook(() => usePOS(), { wrapper })

        await act(async () => { resolveDefault({ id: 1, name: "Por defecto" }) })

        expect(result.current.selectedCustomerId).toBe(1)
    })
})

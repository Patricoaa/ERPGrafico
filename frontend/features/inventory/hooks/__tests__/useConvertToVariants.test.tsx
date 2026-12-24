import { act, renderHook } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

type Post = (url: string, body: unknown, config: { headers: Record<string, string> }) => Promise<unknown>
const post = vi.hoisted(() => vi.fn<Post>())
vi.mock("@/lib/api", async (orig) => ({ ...(await orig<typeof import("@/lib/api")>()), default: { post } }))
vi.mock("@/features/realtime", () => ({ useRealtime: () => ({ markLocalMutation: vi.fn() }) }))

import { useConvertToVariants } from "../useConvertToVariants"

const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
const input = { productId: 7, payload: { variants: [{ values: [10] }] } }
const sentKey = (call: number) => post.mock.calls[call][2].headers["Idempotency-Key"]

describe("useConvertToVariants (ADR-0241)", () => {
    beforeEach(() => { post.mockReset() })

    it("reintenta con la misma clave si no hubo respuesta, para no convertir dos veces", async () => {
        post.mockRejectedValueOnce({ isAxiosError: true, request: {} }).mockResolvedValue({ data: { template: 9, variant: 7, created: [] } })
        const { result } = renderHook(() => useConvertToVariants(), { wrapper })
        await act(async () => { await result.current.convertToVariants(input).catch(() => undefined) })
        await act(async () => { await result.current.convertToVariants(input) })
        expect(post.mock.calls[0][0]).toBe("inventory/products/7/convert-to-variants/")
        expect(sentKey(0)).toBeTruthy()
        expect(sentKey(1)).toBe(sentKey(0))
    })
})

import { afterEach, describe, expect, it, vi } from "vitest"
import { renderHook, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { ReactNode } from "react"

const get = vi.hoisted(() => vi.fn())
vi.mock("@/lib/api", () => ({ default: { get } }))

import { syncServerClock } from "@/lib/business-date"
import { useServerDate } from "../useServerDate"

function setup(debugTools: boolean) {
    get.mockResolvedValue({
        data: { datetime: "2026-11-13T20:35:00+00:00", date: "2026-11-13", year: 2026, month: 11, day: 13, timezone: "America/Santiago", debug_tools: debugTools },
    })
    const client = new QueryClient()
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    const hook = renderHook(() => useServerDate(), { wrapper })
    return { client, hook }
}

describe("useServerDate refetchInterval", () => {
    it("sondea cada 60 s solo con debug_tools", async () => {
        const { client, hook } = setup(true)
        await waitFor(() => expect(hook.result.current.debugTools).toBe(true))
        const opt = client.getQueryCache().find({ queryKey: ["server-time"] })!.observers[0].options.refetchInterval as (q: unknown) => unknown
        expect(opt(client.getQueryCache().find({ queryKey: ["server-time"] }))).toBe(60000)
    })

    it("sin debug_tools espera al cambio de día", async () => {
        const { client, hook } = setup(false)
        await waitFor(() => expect(hook.result.current.datetime).not.toBeNull())
        const q = client.getQueryCache().find({ queryKey: ["server-time"] })!
        const opt = q.observers[0].options.refetchInterval as (q: unknown) => unknown
        const wait = opt(q) as number
        expect(wait).toBeGreaterThan(0)
        expect(wait).toBeLessThanOrEqual(24 * 3600 * 1000 + 1000)
    })
})

describe("useServerDate sin servidor", () => {
    const originalTz = process.env.TZ

    afterEach(() => {
        if (originalTz === undefined) delete process.env.TZ
        else process.env.TZ = originalTz
        vi.useRealTimers()
        vi.restoreAllMocks()
    })

    it("usa el día local, no el de UTC", async () => {
        process.env.TZ = "America/Santiago"
        vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-01T02:30:00Z") }) // 31/12 23:30 en Chile
        syncServerClock(new Date().toISOString()) // los otros casos dejan el reloj en noviembre
        vi.spyOn(console, "warn").mockImplementation(() => {})
        get.mockRejectedValue(new Error("sin red"))
        const client = new QueryClient()
        const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
        const { result } = renderHook(() => useServerDate(), { wrapper })

        await waitFor(() => expect(result.current.dateString).toBe("2026-12-31"))
        expect(result.current.year).toBe(2026)
        expect(result.current.month).toBe(12)
    })
})

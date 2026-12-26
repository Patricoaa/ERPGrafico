import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, renderHook } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { ReactNode } from "react"
import { useDraftSync } from "../useDraftSync"

const auth = vi.hoisted(() => ({ token: "viejo" }))

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: 1 } }) }))
vi.mock("@/lib/client-token", () => ({ getClientToken: () => auth.token }))
vi.mock("@/features/realtime", () => ({ useRealtime: () => ({ markLocalMutation: vi.fn() }) }))
vi.mock("../../operator/useOperatorGate", () => ({ useOperatorGate: () => ({ release: vi.fn(async () => {}) }) }))
vi.mock("../../api/posApi", () => ({
    posApi: {
        lockDraft: async () => ({}),
        unlockDraft: async () => ({}),
        unlockDraftOnUnload: vi.fn(),
        syncDrafts: async () => ({ drafts: [], session_status: "OPEN", closed_by_name: null }),
    },
}))

class FakeSocket {
    static OPEN = 1
    static instances: FakeSocket[] = []
    readyState = 1
    onopen: (() => void) | null = null
    onmessage: ((e: { data: string }) => void) | null = null
    onclose: (() => void) | null = null
    onerror: (() => void) | null = null
    constructor(readonly url: string) { FakeSocket.instances.push(this) }
    send() {}
    close() { this.onclose?.() }
}

function wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe("useDraftSync · reconexión del socket", () => {
    beforeEach(() => {
        auth.token = "viejo"
        FakeSocket.instances = []
        vi.useFakeTimers()
        vi.stubGlobal("WebSocket", FakeSocket)
        vi.spyOn(console, "log").mockImplementation(() => {})
    })
    afterEach(() => {
        vi.useRealTimers()
        vi.unstubAllGlobals()
        vi.restoreAllMocks()
    })

    const drop = () => act(async () => { FakeSocket.instances.at(-1)?.onclose?.() })
    const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })

    it("usa el token vigente en cada intento, no el del montaje", async () => {
        renderHook(() => useDraftSync({ posSessionId: 5 }), { wrapper })
        expect(FakeSocket.instances[0].url).toContain("token=viejo")
        auth.token = "renovado"
        await drop()
        await wait(3000)
        expect(FakeSocket.instances).toHaveLength(2)
        expect(FakeSocket.instances[1].url).toContain("token=renovado")
    })

    it("espacia los intentos seguidos y vuelve al inicio al conectar", async () => {
        renderHook(() => useDraftSync({ posSessionId: 5 }), { wrapper })
        await drop()
        await wait(3000)
        await drop()
        await wait(3000)
        expect(FakeSocket.instances).toHaveLength(2)
        await wait(3000)
        expect(FakeSocket.instances).toHaveLength(3)
        await act(async () => { FakeSocket.instances[2].onopen?.() })
        await drop()
        await wait(3000)
        expect(FakeSocket.instances).toHaveLength(4)
    })
})

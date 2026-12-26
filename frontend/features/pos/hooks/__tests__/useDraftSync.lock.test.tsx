import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, renderHook } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { ReactNode } from "react"
import { toast } from "sonner"
import { useDraftSync } from "../useDraftSync"

const releaseOperator = vi.fn(async (_purpose: string) => {})

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: 1 } }) }))
vi.mock("@/lib/client-token", () => ({ getClientToken: () => "t" }))
vi.mock("@/features/realtime", () => ({ useRealtime: () => ({ markLocalMutation: vi.fn() }) }))
vi.mock("../../operator/useOperatorGate", () => ({ useOperatorGate: () => ({ release: releaseOperator }) }))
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

describe("useDraftSync · aviso de bloqueo perdido", () => {
    beforeEach(() => {
        FakeSocket.instances = []
        releaseOperator.mockClear()
        vi.stubGlobal("WebSocket", FakeSocket)
        vi.spyOn(console, "log").mockImplementation(() => {})
    })
    afterEach(() => {
        vi.unstubAllGlobals()
        vi.restoreAllMocks()
    })

    it("reconoce LOCK_LOST de un bloqueo tomado después de abrir el socket, sin reconectar", async () => {
        const { result } = renderHook(() => useDraftSync({ posSessionId: 5 }), { wrapper })
        await act(async () => { await result.current.acquireLock(7) })
        expect(result.current.activeLockDraftId).toBe(7)

        await act(async () => {
            FakeSocket.instances[0].onmessage?.({ data: JSON.stringify({ event: "LOCK_LOST", draft_id: 7 }) })
        })

        expect(result.current.activeLockDraftId).toBeNull()
        expect(releaseOperator).toHaveBeenCalledWith("DRAFT")
        expect(FakeSocket.instances).toHaveLength(1)
    })

    it.each([[false, 1], [true, 0]])("con el cobro en curso o sin confirmar (%s) avisa %i veces", async (lockLossExpected, times) => {
        const warning = vi.spyOn(toast, "warning").mockImplementation(() => "")
        const { result } = renderHook(() => useDraftSync({ posSessionId: 5, lockLossExpected }), { wrapper })
        await act(async () => { await result.current.acquireLock(7) })
        await act(async () => {
            FakeSocket.instances[0].onmessage?.({ data: JSON.stringify({ event: "LOCK_LOST", draft_id: 7 }) })
        })
        expect(warning).toHaveBeenCalledTimes(times)
        expect(result.current.activeLockDraftId).toBeNull()
    })
})

describe("useDraftSync · cambiar de borrador", () => {
    beforeEach(() => {
        FakeSocket.instances = []
        vi.stubGlobal("WebSocket", FakeSocket)
        vi.spyOn(console, "log").mockImplementation(() => {})
    })
    afterEach(() => {
        vi.unstubAllGlobals()
        vi.restoreAllMocks()
    })

    // Mismo orden que useDrafts.loadDraft: bloquea el nuevo y libera el anterior con la función ya capturada.
    it("liberar el borrador anterior conserva el bloqueo del nuevo", async () => {
        const { result } = renderHook(() => useDraftSync({ posSessionId: 5 }), { wrapper })
        await act(async () => { await result.current.acquireLock(7) })
        const { acquireLock, releaseLock } = result.current

        await act(async () => { await acquireLock(8) })
        await act(async () => { await releaseLock(7) })

        expect(result.current.activeLockDraftId).toBe(8)
    })

    it("liberar el borrador activo sí lo limpia", async () => {
        const { result } = renderHook(() => useDraftSync({ posSessionId: 5 }), { wrapper })
        await act(async () => { await result.current.acquireLock(7) })
        await act(async () => { await result.current.releaseLock(7) })

        expect(result.current.activeLockDraftId).toBeNull()
    })
})

describe("useDraftSync · reconexión del socket", () => {
    beforeEach(() => {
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

    const advance = () => act(async () => { await vi.advanceTimersByTimeAsync(10_000) })

    it("reconecta si la conexión se cae", async () => {
        renderHook(() => useDraftSync({ posSessionId: 5 }), { wrapper })
        act(() => { FakeSocket.instances[0].onclose?.() })
        await advance()

        expect(FakeSocket.instances).toHaveLength(2)
    })

    it("no reconecta después de desmontar", async () => {
        const { unmount } = renderHook(() => useDraftSync({ posSessionId: 5 }), { wrapper })
        unmount()
        await advance()

        expect(FakeSocket.instances).toHaveLength(1)
    })

    it("cancela una reconexión pendiente al desmontar", async () => {
        const { unmount } = renderHook(() => useDraftSync({ posSessionId: 5 }), { wrapper })
        act(() => { FakeSocket.instances[0].onclose?.() })
        unmount()
        await advance()

        expect(FakeSocket.instances).toHaveLength(1)
    })

    it("al cambiar de sesión no vuelve a conectar a la anterior", async () => {
        const { rerender } = renderHook((id: number) => useDraftSync({ posSessionId: id }), { wrapper, initialProps: 5 })
        rerender(6)
        await advance()

        expect(FakeSocket.instances.map((s) => s.url.match(/pos\/(\d+)\//)?.[1])).toEqual(["5", "6"])
    })
})

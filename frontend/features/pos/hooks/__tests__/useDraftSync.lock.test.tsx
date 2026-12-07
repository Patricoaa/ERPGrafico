import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, renderHook } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { ReactNode } from "react"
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
    constructor() { FakeSocket.instances.push(this) }
    send() {}
    close() {}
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
})

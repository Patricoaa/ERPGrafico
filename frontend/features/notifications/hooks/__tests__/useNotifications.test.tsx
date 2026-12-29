import { act, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const m = vi.hoisted(() => ({ info: vi.fn<(title: string, options: { id: string }) => void>(), user: { id: 1 } }))
vi.mock("sonner", () => ({ toast: { info: m.info } }))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: m.user }) }))

import { useNotifications } from "../useNotifications"

class FakeSocket {
    static all: FakeSocket[] = []
    onmessage?: (event: { data: string }) => void
    constructor() { FakeSocket.all.push(this) }
    close() {}
}

beforeEach(() => {
    FakeSocket.all = []
    localStorage.setItem("access_token", "t")
    vi.stubGlobal("WebSocket", FakeSocket)
})
afterEach(() => { vi.unstubAllGlobals(); localStorage.clear() })

it("dos usos a la vez reciben el aviso y comparten el id del toast, así que se ve uno solo", () => {
    const [first, second] = [vi.fn(), vi.fn()]
    renderHook(() => { useNotifications(first); useNotifications(second) })
    const notification = { id: 7, title: "Hola", message: "Prueba", type: "INFO", link: "" }
    act(() => FakeSocket.all.forEach((s) => s.onmessage?.({ data: JSON.stringify({ type: "notification", notification }) })))

    expect(first).toHaveBeenCalledOnce()
    expect(second).toHaveBeenCalledOnce()
    expect(m.info.mock.calls.map(([, options]) => options.id)).toEqual(["notification-7", "notification-7"])
})

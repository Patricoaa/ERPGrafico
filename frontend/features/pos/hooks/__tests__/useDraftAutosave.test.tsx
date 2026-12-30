import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { renderHook } from "@testing-library/react"
import { useDraftAutosave } from "../useDraftAutosave"

type Props = Parameters<typeof useDraftAutosave>[0]

const session = { id: 5 }
const items = [{ id: 1 }]

const base = (over: Partial<Props> = {}): Props => ({
    session,
    items,
    customerId: null,
    discount: 0,
    wizardState: null,
    loading: false,
    save: vi.fn(),
    ...over,
})

describe("useDraftAutosave", () => {
    beforeEach(() => { vi.useFakeTimers() })
    afterEach(() => { vi.useRealTimers() })

    it("guarda una sola vez, 2 s después del último cambio", () => {
        const save = vi.fn()
        const { rerender } = renderHook((p: Props) => useDraftAutosave(p), { initialProps: base({ save }) })
        vi.advanceTimersByTime(1500)
        rerender(base({ save, items: [{ id: 1 }, { id: 2 }] }))
        vi.advanceTimersByTime(1999)
        expect(save).not.toHaveBeenCalled()
        vi.advanceTimersByTime(1)
        expect(save).toHaveBeenCalledTimes(1)
    })

    it("no guarda un carrito que el servidor aún no confirma", () => {
        const save = vi.fn()
        const { rerender } = renderHook((p: Props) => useDraftAutosave(p), { initialProps: base({ save, updating: true }) })
        vi.advanceTimersByTime(5000)
        expect(save).not.toHaveBeenCalled()
        rerender(base({ save }))
        vi.advanceTimersByTime(2000)
        expect(save).toHaveBeenCalledTimes(1)
    })

    it("llama al guardado vigente al vencer el plazo", () => {
        const first = vi.fn()
        const second = vi.fn()
        const props = base({ save: first })
        const { rerender } = renderHook((p: Props) => useDraftAutosave(p), { initialProps: props })
        rerender({ ...props, save: second })
        vi.advanceTimersByTime(2000)
        expect(second).toHaveBeenCalledTimes(1)
        expect(first).not.toHaveBeenCalled()
    })

    it("que cambie solo la función de guardado no reprograma (sin bucle)", () => {
        const props = base()
        const { rerender } = renderHook((p: Props) => useDraftAutosave(p), { initialProps: props })
        vi.advanceTimersByTime(2000)
        const later = vi.fn()
        rerender({ ...props, save: later })
        vi.advanceTimersByTime(10000)
        expect(later).not.toHaveBeenCalled()
    })

    it.each([
        ["sin sesión", { session: null }],
        ["carrito vacío", { items: [] }],
        ["cargando", { loading: true }],
        ["wizard cargando", { wizardState: { isLoading: true } }],
    ])("no guarda: %s", (_label, over) => {
        const save = vi.fn()
        const props = base({ save, ...over })
        renderHook(() => useDraftAutosave(props))
        vi.advanceTimersByTime(5000)
        expect(save).not.toHaveBeenCalled()
    })
})

import { renderHook } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { useReopenOwnDraft } from "../useReopenOwnDraft"

type Options = Parameters<typeof useReopenOwnDraft>[0]

function setup(overrides: Partial<Options> = {}) {
    const loadDraft = vi.fn<(id: number) => Promise<boolean>>().mockResolvedValue(true)
    const setPosMode = vi.fn()
    const base: Options = { sessionId: 7, ready: true, currentDraftId: null, itemsCount: 0, posMode: "SHOPPING", hasUrlDraft: false, loadDraft, setPosMode }
    const view = renderHook((props: Options) => useReopenOwnDraft(props), { initialProps: { ...base, ...overrides } })
    return { loadDraft, setPosMode, view, base }
}

describe("useReopenOwnDraft (P2-21)", () => {
    beforeEach(() => sessionStorage.clear())

    it("reabre el borrador que esta pestaña tenía abierto y vuelve al cobro", async () => {
        sessionStorage.setItem("pos_open_draft:7", JSON.stringify({ id: 42, mode: "CHECKOUT" }))
        const { loadDraft, setPosMode } = setup()
        await vi.waitFor(() => expect(setPosMode).toHaveBeenCalledWith("CHECKOUT"))
        expect(loadDraft).toHaveBeenCalledWith(42)
    })

    it("no hace nada sin borrador guardado, con el carrito lleno o con ?draftId=", () => {
        sessionStorage.setItem("pos_open_draft:7", JSON.stringify({ id: 42, mode: "SHOPPING" }))
        for (const overrides of [{ itemsCount: 2 }, { hasUrlDraft: true }, { currentDraftId: 9 }] as Array<Partial<Options>>) {
            const { loadDraft } = setup(overrides)
            expect(loadDraft).not.toHaveBeenCalled()
        }
        sessionStorage.clear()
        expect(setup().loadDraft).not.toHaveBeenCalled()
    })

    it("olvida el borrador si ya no se puede abrir", async () => {
        sessionStorage.setItem("pos_open_draft:7", JSON.stringify({ id: 42, mode: "SHOPPING" }))
        const loadDraft = vi.fn<(id: number) => Promise<boolean>>().mockRejectedValue(new Error("bloqueado"))
        setup({ loadDraft })
        await vi.waitFor(() => expect(sessionStorage.getItem("pos_open_draft:7")).toBeNull())
    })

    it("recuerda el borrador abierto y lo olvida al terminar la venta", async () => {
        const { view, base } = setup()
        view.rerender({ ...base, currentDraftId: 5, itemsCount: 1, posMode: "CHECKOUT" })
        expect(JSON.parse(sessionStorage.getItem("pos_open_draft:7") ?? "null")).toEqual({ id: 5, mode: "CHECKOUT" })
        view.rerender({ ...base, currentDraftId: null, itemsCount: 0 })
        expect(sessionStorage.getItem("pos_open_draft:7")).toBeNull()
    })
})

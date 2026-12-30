import type { ComponentProps } from "react"
import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { DraftBar } from "../DraftBar"
import type { SyncDraft } from "../../hooks/useDraftSync"

const draft = (id: number, over: Partial<SyncDraft> = {}): SyncDraft => ({
    id, name: `Venta ${id}`, session_local_id: id, item_count: 2, total_gross: 1000, wizard_state: null, ...over,
} as SyncDraft)
const drafts = [draft(1, { is_locked: true, locked_by_name: "Ana" }), draft(2, { wizard_state: { phaseId: "customer" } } as Partial<SyncDraft>)]

type Props = ComponentProps<typeof DraftBar>
const setup = (over: Partial<Props> = {}) => {
    const props: Props = {
        drafts, currentDraftId: 2, hasItems: true, save: { status: "idle" }, onOpen: vi.fn(), onRetrySave: vi.fn(),
        getLockInfo: id => ({ isLocked: id === 1, isOwnLock: false }), ...over,
    }
    render(<DraftBar {...props} />)
    return props
}
const chip = (name: RegExp) => screen.getByRole("button", { name })
const mark = () => document.querySelector("[data-save]")

describe("DraftBar", () => {
    it.each(["saving", "saved", "error"] as const)("al estar en «%s» el borrador actual conserva el icono de su paso", (status) => {
        setup({ save: { status, savedAt: 1 } })
        const current = chip(/Fase: Cliente/)
        expect(current.querySelector("svg.lucide-user")).toBeTruthy()
        expect(current.contains(mark())).toBe(true)
        expect(mark()?.getAttribute("data-save")).toBe(status)
        expect(document.querySelectorAll("[data-save]")).toHaveLength(1)
        expect(chip(/En uso por Ana/).querySelector("svg.lucide-lock")).toBeTruthy()
    })

    it("al tocar el actual reintenta si falló y si no lo abre", () => {
        const failed = setup({ save: { status: "error" } })
        fireEvent.click(chip(/No se pudo guardar/))
        expect(failed.onRetrySave).toHaveBeenCalled()
        expect(failed.onOpen).not.toHaveBeenCalled()
        fireEvent.click(chip(/Venta 1/))
        expect(failed.onOpen).toHaveBeenCalledWith(drafts[0])
    })

    it("un carrito que aún no es borrador muestra su guardado en «Nuevo»", () => {
        setup({ drafts: [], currentDraftId: null, save: { status: "saving" } })
        expect(chip(/Guardando/).textContent).toBe("Nuevo")
    })

    it("en pantallas chicas solo queda el actual", () => {
        setup()
        expect(chip(/Venta 1/).className).toContain("hidden")
        expect(chip(/Venta 2/).className).not.toMatch(/(^| )hidden/)
    })

    it("el actual se muestra aunque no esté entre los primeros", () => {
        setup({ drafts: [1, 2, 3, 4, 5, 6].map(id => draft(id)), currentDraftId: 6 })
        expect(screen.getAllByRole("button").map(b => b.textContent)).toEqual(["#6", "#1", "#2", "#3", "#4"])
    })
})

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { render, screen, fireEvent } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { UniversalSearch } from "@/components/shared"

const mocks = vi.hoisted(() => ({
    push: vi.fn(),
    openEntity: vi.fn(),
    results: [] as Array<Record<string, unknown>>,
}))

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push, replace: vi.fn() }) }))
vi.mock("@/hooks/useUniversalSearch", () => ({ useUniversalSearch: () => ({ results: mocks.results, isLoading: false }) }))
vi.mock("@/components/providers/GlobalModalProvider", () => ({
    useGlobalModalActions: () => ({ openEntity: mocks.openEntity, runGuarded: (action: () => void) => action() }),
}))

const ORDER = { label: "sales.saleorder", id: 7, display: "OV-7", title: "Orden", title_plural: "Órdenes", icon: "receipt", content_type_id: 1 }
vi.mock("@/contexts/BrandingProvider", () => ({ useBranding: () => ({ logo: null, company: null }) }))

describe("UniversalSearch", () => {
    it("conserva lo que se escribe con el diálogo abierto", async () => {
        const user = userEvent.setup()
        render(<UniversalSearch />)
        await user.click(screen.getByRole("button", { name: /búsqueda universal/i }))
        const input = await screen.findByRole("combobox")
        await user.type(input, "factura 12")
        expect(input).toHaveValue("factura 12")
    })

    it("limpia la búsqueda al volver a abrir", async () => {
        const user = userEvent.setup()
        render(<UniversalSearch />)
        const trigger = screen.getByRole("button", { name: /búsqueda universal/i })
        await user.click(trigger)
        await user.type(await screen.findByRole("combobox"), "abc")
        await user.click(screen.getByRole("button", { name: /cerrar búsqueda/i }))
        await user.click(trigger)
        expect(await screen.findByRole("combobox")).toHaveValue("")
    })

    describe("elegir un resultado abre su registro sin navegar", () => {
        beforeEach(() => {
            mocks.results = [ORDER]
            mocks.openEntity.mockReset()
            mocks.push.mockReset()
        })
        afterEach(() => { mocks.results = [] })

        it("con Enter", async () => {
            const user = userEvent.setup()
            render(<UniversalSearch />)
            await user.click(screen.getByRole("button", { name: /búsqueda universal/i }))
            await user.type(await screen.findByRole("combobox"), "ov{Enter}")
            expect(mocks.openEntity).toHaveBeenCalledWith("sales.saleorder", 7, undefined, undefined, { display: "OV-7" })
            expect(mocks.push).not.toHaveBeenCalled()
            expect(screen.queryByRole("combobox")).not.toBeInTheDocument()
        })

        it("con clic en la fila", async () => {
            const user = userEvent.setup()
            render(<UniversalSearch />)
            await user.click(screen.getByRole("button", { name: /búsqueda universal/i }))
            await user.click(await screen.findByRole("option", { name: /OV-7/ }))
            expect(mocks.openEntity).toHaveBeenCalledWith("sales.saleorder", 7, undefined, undefined, { display: "OV-7" })
            expect(mocks.push).not.toHaveBeenCalled()
        })
    })

    describe("modo controlado (un solo buscador en el shell)", () => {
        beforeEach(() => { mocks.results = [ORDER]; mocks.openEntity.mockReset() })
        afterEach(() => { mocks.results = [] })

        it("Ctrl+K pide abrir al dueño del estado", () => {
            const onOpenChange = vi.fn()
            render(<UniversalSearch open={false} onOpenChange={onOpenChange} renderTrigger={() => null} />)
            fireEvent.keyDown(document, { key: "k", ctrlKey: true })
            expect(onOpenChange).toHaveBeenCalledWith(true)
        })

        it("avisa al abrir un resultado para cerrar el panel del riel", async () => {
            const user = userEvent.setup()
            const onResultOpen = vi.fn()
            const onOpenChange = vi.fn()
            render(<UniversalSearch open onOpenChange={onOpenChange} onResultOpen={onResultOpen} renderTrigger={() => null} />)
            await user.type(await screen.findByRole("combobox"), "ov{Enter}")
            expect(mocks.openEntity).toHaveBeenCalled()
            expect(onResultOpen).toHaveBeenCalled()
            expect(onOpenChange).toHaveBeenCalledWith(false)
        })
    })
})

describe("UniversalSearch · destinos (Ctrl K navega, ADR-0246)", () => {
    const destination = { id: "new-work-order", title: "Nueva orden de trabajo", kind: "Acción" as const, href: "/production/orders?new=true", icon: "factory", keywords: [] }

    it("ofrece la pantalla o acción y navega con Enter", async () => {
        mocks.push.mockReset()
        const user = userEvent.setup()
        render(<UniversalSearch findDestinations={(q) => (q.includes("ot") ? [destination] : [])} />)
        await user.click(screen.getByRole("button", { name: /búsqueda universal/i }))
        await user.type(await screen.findByRole("combobox"), "ot{Enter}")
        expect(mocks.push).toHaveBeenCalledWith("/production/orders?new=true")
        expect(screen.queryByRole("combobox")).not.toBeInTheDocument()
    })

    it("sin destinos se comporta como antes", async () => {
        const user = userEvent.setup()
        render(<UniversalSearch />)
        await user.click(screen.getByRole("button", { name: /búsqueda universal/i }))
        await user.type(await screen.findByRole("combobox"), "ot")
        expect(screen.queryByRole("option")).not.toBeInTheDocument()
    })
})

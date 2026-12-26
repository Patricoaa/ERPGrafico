import { beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, within } from "@testing-library/react"

// Objetos estables entre renders, como los entrega React Query: un objeto nuevo por render
// re-dispararía el `form.reset(settings)` del efecto en bucle.
const state = vi.hoisted(() => ({
    previewPayloads: [] as unknown[],
    documentSettings: {
        settings: {
            template: "sobria", paper_size: "letter", footer_text: "Banco Estado",
            sale_order_terms: "Validez 15 días", purchase_order_terms: "", work_order_terms: "",
        },
        isLoading: false,
        updateSettings: () => Promise.resolve(),
    },
    company: { settings: { brand_color: "" } },
}))

vi.mock("../../hooks/useDocumentSettings", () => ({
    useDocumentSettings: () => state.documentSettings,
    useDocumentPreview: (payload: unknown) => {
        state.previewPayloads.push(payload)
        return { url: "blob:preview", isLoading: false, isError: false }
    },
}))
vi.mock("../../hooks/useCompanySettings", () => ({
    useCompanySettings: () => state.company,
}))
vi.mock("@/hooks/useAutoSaveForm", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/hooks/useAutoSaveForm")>()),
    useAutoSaveForm: () => ({ status: "idle", invalidReason: null, lastSavedAt: null, retry: vi.fn() }),
}))
vi.mock("@/hooks/useUnsavedChangesGuard", () => ({ useUnsavedChangesGuard: vi.fn() }))

import { DocumentSettingsView } from "../DocumentSettingsView"

/** ADR-0169 §5: plantilla completa + papel + pie, con vista previa de los valores sin guardar. */
describe("DocumentSettingsView", () => {
    beforeEach(() => {
        state.company = { settings: { brand_color: "" } }
        state.previewPayloads = []
    })

    it("offers the four templates and previews the saved values", () => {
        render(<DocumentSettingsView />)

        for (const name of ["Sobria", "Corporativa", "Clásica", "Técnica"]) {
            expect(screen.getByText(name)).toBeTruthy()
        }
        expect(screen.getByTitle("Vista previa del documento")).toBeTruthy()
        expect(state.previewPayloads.at(-1)).toEqual({
            template: "sobria", paper_size: "letter", footer_text: "Banco Estado", brand_color: "",
            sale_order_terms: "Validez 15 días", purchase_order_terms: "", work_order_terms: "",
        })
        expect(screen.getByText("Instrucciones de planta (orden de trabajo)")).toBeTruthy()
    })

    it("previews the picked template with the company brand color before saving", () => {
        state.company = { settings: { brand_color: "#0f766e" } }
        render(<DocumentSettingsView />)

        fireEvent.click(screen.getByText("Corporativa"))

        expect(state.previewPayloads.at(-1)).toMatchObject({ template: "corporativa", brand_color: "#0f766e" })
        expect(screen.getByText("Usa el color de marca definido en Identidad Visual.")).toBeTruthy()
    })

    it("elige la plantilla en un segmentado con las cuatro opciones", () => {
        render(<DocumentSettingsView />)
        const group = screen.getByLabelText("Plantilla")
        const options = within(group).getAllByRole("radio")
        expect(options.map((option) => option.textContent)).toEqual(["Sobria", "Corporativa", "Clásica", "Técnica"])
        expect(options[0]).toHaveAttribute("aria-checked", "true")
        expect(screen.getByText("Solo negro y filetes finos. Neutra para cualquier documento.")).toBeTruthy()
    })

    it("la vista previa comparte la rejilla con Documentos", () => {
        render(<DocumentSettingsView />)
        const grid = screen.getByTestId("documents-layout")
        expect(grid).toContainElement(screen.getByRole("heading", { name: "Documentos" }))
        expect(grid).toContainElement(screen.getByRole("heading", { name: "Vista previa" }))
    })

    it("mientras carga, la silueta es el propio formulario", () => {
        const saved = state.documentSettings
        state.documentSettings = { ...saved, settings: undefined as unknown as typeof saved.settings, isLoading: true }
        render(<DocumentSettingsView />)
        state.documentSettings = saved
        const shell = screen.getByLabelText("Cargando configuración de documentos")
        expect(within(shell).getByText("Tamaño de papel")).toBeInTheDocument()
    })
})

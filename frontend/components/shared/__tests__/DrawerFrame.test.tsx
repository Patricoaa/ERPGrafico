import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { DrawerFrame } from "../DrawerFrame"

const base = { open: true, onOpenChange: vi.fn(), side: "left" as const, defaultSize: "600px", title: "Ficha", loadingLabel: "Cargando ficha", errorLabel: "No se pudo cargar la ficha" }

describe("DrawerFrame (ADR-0170)", () => {
    it("muestra el cuerpo y el aviso sobre él", () => {
        render(<DrawerFrame {...base} banner={<p>aviso</p>}><p>cuerpo</p></DrawerFrame>)
        expect(screen.getByText("aviso")).toBeInTheDocument()
        expect(screen.getByText("cuerpo")).toBeInTheDocument()
    })

    it("mientras carga muestra el skeleton y no el cuerpo", () => {
        render(<DrawerFrame {...base} isLoading><p>cuerpo</p></DrawerFrame>)
        expect(screen.getByLabelText("Cargando ficha")).toBeInTheDocument()
        expect(screen.queryByText("cuerpo")).toBeNull()
    })

    it("con error muestra el mensaje en línea y no el cuerpo", () => {
        render(<DrawerFrame {...base} error={new Error("sin red")}><p>cuerpo</p></DrawerFrame>)
        expect(screen.getByText(/No se pudo cargar la ficha: sin red/)).toBeInTheDocument()
        expect(screen.queryByText("cuerpo")).toBeNull()
    })
})

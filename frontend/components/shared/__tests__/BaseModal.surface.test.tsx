import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { BaseModal } from "@/components/shared"

const surfaceOf = (variant?: "wizard") => {
    render(<BaseModal open onOpenChange={vi.fn()} title="Prueba" variant={variant}>cuerpo</BaseModal>)
    return screen.getByRole("dialog")
}

describe("BaseModal — superficie (ADR-0218)", () => {
    it("un asistente usa bg-card", () => {
        const dialog = surfaceOf("wizard")
        expect(dialog).toHaveClass("bg-card")
        expect(dialog).not.toHaveClass("bg-background")
    })

    it("el resto conserva el fondo del diálogo", () => {
        expect(surfaceOf()).toHaveClass("bg-background")
    })
})

describe("BaseModal — tamaño workspace (ADR-0250)", () => {
    it("llena la pantalla sin que el tope general de alto lo recorte", () => {
        render(<BaseModal open onOpenChange={vi.fn()} title="Prueba" size="workspace">cuerpo</BaseModal>)
        const dialog = screen.getByRole("dialog")
        expect(dialog).toHaveClass("max-w-[1600px]", "h-[calc(100dvh-1rem)]", "max-h-[calc(100dvh-1rem)]")
        expect(dialog).not.toHaveClass("max-h-[95vh]")
    })
})

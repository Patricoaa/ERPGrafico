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

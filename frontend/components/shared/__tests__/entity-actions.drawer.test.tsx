import { render, screen } from "@testing-library/react"
import { describe, it, expect, vi } from "vitest"
import { createEntityActions, toDrawerItems, type StructuredAction } from "@/components/shared"

describe("acciones de registro en el drawer (ADR-0171)", () => {
    it("toDrawerItems descarta la navegación y conserva archivar como destructiva", () => {
        const actions: StructuredAction[] = [
            { action: "edit", onClick: vi.fn() },
            { action: "archive", onClick: vi.fn() },
        ]
        const items = toDrawerItems(actions)
        expect(items).toHaveLength(1)
        expect(items[0]).toMatchObject({ id: "archive", label: "Archivar", destructive: true })
    })

    it("surface 'drawer' no aparece en la fila", () => {
        const def = createEntityActions<{ id: number }, object>(() => [
            { action: "edit", onClick: vi.fn() },
            { action: "print", surface: "drawer", onClick: vi.fn() },
        ])
        render(<>{def.forCollection({})({ id: 1 }, "table")}</>)
        expect(screen.getByRole("button", { name: "Editar" })).toBeInTheDocument()
        expect(screen.queryByRole("button", { name: "Más acciones" })).toBeNull()
    })

    it("structured devuelve las acciones; una definición JSX legada devuelve []", () => {
        const def = createEntityActions<{ id: number }, object>(() => [{ action: "archive", onClick: vi.fn() }])
        expect(def.structured({ id: 1 }, {})).toHaveLength(1)
        const legacy = createEntityActions<{ id: number }, object>(() => <span>x</span>)
        expect(legacy.structured({ id: 1 }, {})).toEqual([])
    })
})

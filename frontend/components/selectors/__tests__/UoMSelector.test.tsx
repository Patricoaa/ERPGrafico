import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type React from "react"

import { Button } from "@/components/ui/button"
import { UoMSelector } from "../UoMSelector"

const drawerProps = vi.hoisted(() => ({ lockedCategoryId: undefined as number | undefined }))

vi.mock("@/features/inventory/components/UoMDrawer", () => ({
    UoMDrawer: ({ lockedCategoryId, onOpenChange, onSuccess }: {
        lockedCategoryId?: number
        onOpenChange: (open: boolean) => void
        onSuccess: (uom: { id: number }) => void
    }) => {
        drawerProps.lockedCategoryId = lockedCategoryId
        return <Button onClick={() => { onOpenChange(false); onSuccess({ id: 9 }) }}>guardar unidad</Button>
    },
}))

const uoms = [
    { id: 1, name: "Kilogramo", category: 1, ratio: 1 },
    { id: 2, name: "Gramo", category: 1, ratio: 0.001 },
    { id: 3, name: "Metro", category: 2, ratio: 1 },
]
const product = { id: 5, name: "Tinta", uom: 1 }

type Props = React.ComponentProps<typeof UoMSelector>
const selector = (props: Partial<Props> = {}) => <UoMSelector value="" onChange={vi.fn()} uoms={uoms} {...props} />

const openList = () => fireEvent.click(screen.getByRole("combobox"))
/** The search row holds the only button inside the popover. */
const createButton = () => screen.getByPlaceholderText("Buscar UdM...").parentElement!.parentElement!.querySelector("button")

describe("UoMSelector: crear unidad", () => {
    beforeEach(() => { drawerProps.lockedCategoryId = undefined })

    it("crea y selecciona la unidad cuando la lista ya la incluye", async () => {
        const onChange = vi.fn()
        const { rerender } = render(selector({ onChange }))
        openList()
        fireEvent.click(createButton()!)
        fireEvent.click(await screen.findByText("guardar unidad"))
        expect(onChange).not.toHaveBeenCalled()

        rerender(selector({ onChange, uoms: [...uoms, { id: 9, name: "Tonelada", category: 1, ratio: 1000 }] }))
        expect(onChange).toHaveBeenCalledExactlyOnceWith("9")
        expect(screen.queryByText("guardar unidad")).toBeNull()
    })

    it("en una lista limitada a una categoría, la fija en el formulario", async () => {
        render(selector({ product, context: "purchase" }))
        openList()
        expect(screen.queryByText("Metro")).toBeNull()
        fireEvent.click(createButton()!)
        await screen.findByText("guardar unidad")
        expect(drawerProps.lockedCategoryId).toBe(1)
    })

    it.each(["sale", "stock"] as const)("sin botón cuando el producto limita las unidades (%s)", (context) => {
        render(selector({ product, context }))
        openList()
        expect(createButton()).toBeNull()
    })

    it("showPlusButton={false} lo oculta", () => {
        render(selector({ showPlusButton: false }))
        openList()
        expect(createButton()).toBeNull()
    })
})

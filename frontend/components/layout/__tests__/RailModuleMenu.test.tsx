import { fireEvent, render, screen } from "@testing-library/react"
import { Package } from "lucide-react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { RailModuleMenu } from "../RailModuleMenu"

describe("RailModuleMenu", () => {
    beforeEach(() => { vi.useFakeTimers() })
    afterEach(() => { vi.useRealTimers() })

    const setup = () => {
        const onOpenChange = vi.fn()
        const view = render(
            <RailModuleMenu label="Inventario" icon={Package} isActive={false} navigation={undefined} open={false} onOpenChange={onOpenChange} />
        )
        fireEvent.mouseLeave(screen.getByRole("button", { name: "Inventario" }))
        return { onOpenChange, ...view }
    }

    it("se cierra poco después de salir el puntero", () => {
        const { onOpenChange } = setup()
        vi.advanceTimersByTime(200)
        expect(onOpenChange).toHaveBeenCalledWith(false)
    })

    it("no avisa del cierre si se desmonta antes", () => {
        const { onOpenChange, unmount } = setup()
        unmount()
        vi.advanceTimersByTime(200)
        expect(onOpenChange).not.toHaveBeenCalled()
    })
})

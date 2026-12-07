import { cleanup, fireEvent, render } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { Numpad } from "../Numpad"

afterEach(cleanup)

describe("Numpad · teclado", () => {
    it("usa el onChange y el value vigentes aunque solo cambie el callback", () => {
        const first = vi.fn()
        const second = vi.fn()
        const { rerender } = render(<Numpad value="1" onChange={first} />)

        fireEvent.keyDown(window, { key: "2" })
        expect(first).toHaveBeenLastCalledWith("12")

        rerender(<Numpad value="1" onChange={second} />)
        fireEvent.keyDown(window, { key: "3" })

        expect(second).toHaveBeenCalledWith("13")
        expect(first).toHaveBeenCalledTimes(1)
    })
})

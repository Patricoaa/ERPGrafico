import { render } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

const sonner = vi.hoisted(() => vi.fn((_props: Record<string, unknown>) => null))
vi.mock("sonner", () => ({ Toaster: (props: Record<string, unknown>) => sonner(props) }))
vi.mock("next-themes", () => ({ useTheme: () => ({ theme: "light" }) }))

import { Toaster } from "../sonner"

/** P2-14: los avisos apilados tapaban los botones del pie; la pila queda corta y colapsada. */
describe("Toaster", () => {
    it("limita la pila a 3, colapsada y de 4 s", () => {
        render(<Toaster />)
        const props = sonner.mock.calls.at(-1)?.[0]
        expect(props).toMatchObject({ visibleToasts: 3, expand: false, duration: 4000 })
    })

    it("deja libre la zona del pie de formularios y paneles (5 rem)", () => {
        render(<Toaster />)
        const props = sonner.mock.calls.at(-1)?.[0]
        expect(props).toMatchObject({ offset: { bottom: "5rem" }, mobileOffset: { bottom: "5rem" } })
    })

    it("cada pantalla puede sobrescribir la posición (el POS usa arriba a la izquierda)", () => {
        render(<Toaster position="top-left" />)
        expect(sonner.mock.calls.at(-1)?.[0]).toMatchObject({ position: "top-left" })
    })
})

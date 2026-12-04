import { describe, expect, it } from "vitest"
import { render, screen } from "@testing-library/react"

import { Select, SelectTrigger, SelectValue } from "./select"

describe("SelectTrigger", () => {
    it("recorta el valor largo en vez de ensanchar el control", () => {
        render(<Select><SelectTrigger aria-label="Plantilla"><SelectValue /></SelectTrigger></Select>)
        const { className } = screen.getByRole("combobox", { name: "Plantilla" })
        expect(className).toContain("*:data-[slot=select-value]:line-clamp-1")
        expect(className).toContain("*:data-[slot=select-value]:min-w-0")
        expect(className).not.toContain(" *[data-slot")
    })
})

import { render, screen } from "@testing-library/react"
import { describe, it, expect } from "vitest"

import { DataCell } from "../DataTableCells"

/** Fase 2b-2: el prefijo del folio va atenuado; el texto completo no cambia. */
describe("DataCell.Code folio prefix", () => {
    it.each([
        ["OV-34", "OV-", "34"],
        ["FACC-F1006", "FACC-", "F1006"],
        ["ch-0012", "ch-", "0012"],
    ])("%s: muted prefix %s, number %s, full text intact", (folio, prefix) => {
        const { container } = render(<DataCell.Code>{folio}</DataCell.Code>)
        expect(screen.getByText(prefix)).toHaveClass("text-muted-foreground")
        expect(container.textContent).toBe(folio)
    })

    it.each(["Sin-Dato", "ABCDEFGH-1", "12345", "SKU", "A-B-C"])("%s is left whole (no prefix to mute)", (value) => {
        const { container } = render(<DataCell.Code>{value}</DataCell.Code>)
        expect(container.querySelector(".text-muted-foreground")).toBeNull()
        expect(container.textContent).toBe(value)
    })

    it("a non-string child is returned as is", () => {
        render(<DataCell.Code><b>OV-34</b></DataCell.Code>)
        expect(screen.getByText("OV-34")).toBeInTheDocument()
    })
})

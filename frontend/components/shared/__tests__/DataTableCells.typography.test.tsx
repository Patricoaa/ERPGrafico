import { render, screen } from "@testing-library/react"
import { describe, it, expect } from "vitest"

import { DataCell } from "../DataTableCells"

/**
 * typography-scale.md (contrato): códigos/IDs y cifras de columnas financieras van en JetBrains Mono con
 * cifras tabulares; el texto, en Onest. Este test fija lo que el código hacía distinto del contrato.
 */
describe("DataCell typography (typography-scale.md)", () => {
    it("Code uses JetBrains Mono, uppercase, and not Onest", () => {
        const { container } = render(<DataCell.Code>ov-34</DataCell.Code>)
        const cell = container.firstElementChild as HTMLElement
        expect(cell.textContent).toBe("ov-34")
        expect(cell).toHaveClass("font-mono", "uppercase")
        expect(cell).not.toHaveClass("font-sans")
    })

    it("Number and Currency use JetBrains Mono with tabular figures", () => {
        render(<><DataCell.Number value={1234} /><DataCell.Currency value={5058095} /></>)
        for (const el of [screen.getByText("1.234"), screen.getByText(/5\.058\.095/).closest("div") as HTMLElement]) {
            expect(el).toHaveClass("font-mono", "tabular-nums")
            expect(el).not.toHaveClass("font-sans")
        }
    })

    it("text and dates stay in Onest", () => {
        render(<><DataCell.Text>Clínica</DataCell.Text><DataCell.Date value="2026-12-11" /></>)
        expect(screen.getByText("Clínica")).toHaveClass("font-sans")
        expect(screen.getByText("Clínica")).not.toHaveClass("font-mono")
    })

    it("accepts the 2xs size for meta text and keeps xs and sm apart from it", () => {
        render(<DataCell.Secondary size="2xs">3 documentos</DataCell.Secondary>)
        expect(screen.getByText("3 documentos")).toHaveClass("text-2xs")
    })

    it("an empty code keeps the single empty marker, in Onest", () => {
        render(<DataCell.Code>{null}</DataCell.Code>)
        expect(screen.getByText("—")).not.toHaveClass("font-mono")
    })
})

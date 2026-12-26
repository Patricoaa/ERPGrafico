import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { F29NotesSummary } from "../F29NotesSummary"
import { F29ChargesStep } from "../F29ChargesStep"

/** P2-18: el F29 explica por qué el IVA no es el 19 % de «Afectas» (restan las notas de crédito). */
describe("F29NotesSummary", () => {
    it("sin notas no muestra nada", () => {
        const { container } = render(<F29NotesSummary debitNotes={0} creditNotes={0} netBase={1000} />)
        expect(container).toBeEmptyDOMElement()
    })

    it("muestra la nota de crédito restando y la base neta", () => {
        render(<F29NotesSummary creditNotes={21900} netBase={1140475} />)
        expect(screen.getByText("Menos: notas de crédito")).toBeInTheDocument()
        expect(screen.getByText(/-.*21\.900/)).toBeInTheDocument()
        expect(screen.getByText("Base neta afecta")).toBeInTheDocument()
        expect(screen.queryByText("Más: notas de débito")).toBeNull()
    })
})

describe("F29ChargesStep", () => {
    it("no rotula una tasa de retención fija", () => {
        render(
            <F29ChargesStep
                readOnly={false}
                onChange={() => {}}
                values={{ ppm_amount: 0, withholding_tax: 0, second_category_tax: 0, loan_retention: 0, vat_correction_amount: 0, vat_credit_carryforward: 0 }}
            />,
        )
        expect(screen.getByText("Retención Honorarios")).toBeInTheDocument()
        expect(screen.queryByText(/13[.,]75/)).toBeNull()
    })
})

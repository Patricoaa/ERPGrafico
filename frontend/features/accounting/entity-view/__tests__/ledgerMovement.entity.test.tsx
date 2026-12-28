import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { Collection, useEntityCollection } from "@/components/entity-view"
import type { LedgerMovement } from "../../types"
import { ledgerMovementDrawerViews, ledgerMovementEntity } from "../ledgerMovement.entity"

const base = { date: "2026-12-01", debit: 100, credit: 0, balance: 100 }
const rows: LedgerMovement[] = [
    { ...base, id: 1, entry_id: 31, description: "Venta FAC-31", label: "CXC · Cliente" },
    { ...base, id: 2, entry_id: 32, description: "Pago ING-32", label: "" },
]

function Table() {
    const collection = useEntityCollection(ledgerMovementEntity, { rows }, { pagination: { mode: "none" } })
    return <Collection.Root collection={collection}><Collection.View table={ledgerMovementDrawerViews.table} /></Collection.Root>
}

describe("movimientos del libro mayor", () => {
    it("muestran la glosa del asiento, no la etiqueta del apunte", () => {
        render(<Table />)
        expect(screen.getByText("Glosa")).toBeInTheDocument()
        expect(screen.getByText("Venta FAC-31")).toBeInTheDocument()
        expect(screen.getByText("Pago ING-32")).toBeInTheDocument()
        expect(screen.queryByText("CXC · Cliente")).toBeNull()
    })
})

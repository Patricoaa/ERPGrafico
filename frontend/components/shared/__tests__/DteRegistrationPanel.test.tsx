import { useState } from "react"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { Button } from "@/components/ui/button"
import { emptyDteRegistration, type DteRegistrationData } from "@/lib/dte"
import { DteRegistrationPanel } from "../DteRegistrationPanel"

const m = vi.hoisted(() => ({ closed: false, checked: [] as string[] }))

vi.mock("@/hooks/periodClosedApi", () => ({
    checkTaxPeriodClosed: async (date: string) => { m.checked.push(date); return { is_closed: m.closed } },
    checkAccountingPeriodClosed: async () => ({ is_closed: false }),
}))
vi.mock("@/features/tax", () => ({
    FiscalMatchPickerPanel: ({ onAssign }: { onAssign: (id: number, folio: string, item: { date: string }) => void }) => (
        <Button type="button" onClick={() => onAssign(9, "900", { date: "2026-10-15" })}>Elegir</Button>
    ),
}))

function Host({ onChange, onPeriod }: { onChange: (d: DteRegistrationData) => void; onPeriod: (v: boolean) => void }) {
    const [data, setData] = useState(emptyDteRegistration("FACTURA", "2026-12-27"))
    return (
        <DteRegistrationPanel
            data={data}
            onChange={(next) => { setData(next); onChange(next) }}
            onPeriodValidityChange={onPeriod}
            direction="purchase"
            fiscalMatchContext={{ sii_code: 33 }}
        />
    )
}

describe("DteRegistrationPanel — documento del SII", () => {
    beforeEach(() => { m.closed = false; m.checked = [] })

    it("muestra la fecha de emisión del documento elegido y revisa su período", async () => {
        const onChange = vi.fn()
        const onPeriod = vi.fn()
        render(<Host onChange={onChange} onPeriod={onPeriod} />)

        await userEvent.click(await screen.findByRole("button", { name: "Elegir" }))

        expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ pickedFiscalMatchId: 9, pickedFiscalMatchDate: "2026-10-15" }))
        expect(screen.getByText(/15\/10\/2026/)).toBeInTheDocument()
        await waitFor(() => expect(m.checked).toEqual(["2026-10-15"]))
        expect(onPeriod).toHaveBeenLastCalledWith(true)
    })

    it("con el período cerrado lo dice e invalida el paso, hasta desvincular", async () => {
        m.closed = true
        const onPeriod = vi.fn()
        render(<Host onChange={vi.fn()} onPeriod={onPeriod} />)

        await userEvent.click(await screen.findByRole("button", { name: "Elegir" }))

        expect(await screen.findByText(/período tributario.*está cerrado|periodo tributario.*está cerrado/i)).toBeInTheDocument()
        expect(onPeriod).toHaveBeenLastCalledWith(false)

        await userEvent.click(screen.getByRole("button", { name: "Desvincular" }))
        expect(onPeriod).toHaveBeenLastCalledWith(true)
    })
})

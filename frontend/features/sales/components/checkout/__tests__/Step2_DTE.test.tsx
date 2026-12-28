import { describe, expect, it, vi } from "vitest"
import { render, screen } from "@testing-library/react"
import { Step2_DTE } from "../Step2_DTE"
import type { CheckoutDTEData } from "../../../types"

vi.mock("@/features/settings", () => ({ useBillingSettingsQuery: () => ({ settings: undefined }) }))
vi.mock("@/hooks/useServerDate", () => ({ useServerDate: () => ({ dateString: "2026-11-15" }) }))

const panel = vi.hoisted(() => ({ context: null as unknown }))
vi.mock("@/components/shared", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/components/shared")>()),
    DteRegistrationPanel: ({ fiscalMatchContext }: { fiscalMatchContext: unknown }) => {
        panel.context = fiscalMatchContext
        return null
    },
}))

describe("Step2_DTE", () => {
    it("la opción boleta avisa que con terminal integrado se emite automáticamente (ADR-0140)", () => {
        const dteData = { type: "BOLETA" } as CheckoutDTEData
        render(<Step2_DTE dteData={dteData} setDteData={vi.fn()} />)
        expect(
            screen.getByText("Consumidor final. Si se cobra con terminal integrado se emite automáticamente con folio SII o TUU.")
        ).toBeTruthy()
    })

    it("el monto ordena los candidatos del SII", () => {
        render(<Step2_DTE dteData={{ type: "FACTURA" } as CheckoutDTEData} setDteData={vi.fn()} total={1190} />)
        expect(panel.context).toMatchObject({ sii_code: 33, amount: 1190 })
    })
})

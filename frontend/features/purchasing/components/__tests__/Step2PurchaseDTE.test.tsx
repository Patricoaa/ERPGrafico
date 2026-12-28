import { describe, expect, it, vi } from "vitest"
import { render } from "@testing-library/react"
import { Step2_PurchaseDTE } from "../checkout/Step2_PurchaseDTE"
import type { DTEData } from "../../types"

const panel = vi.hoisted(() => ({ context: null as unknown }))
vi.mock("@/features/settings", () => ({ useBillingSettingsQuery: () => ({ settings: undefined }) }))
vi.mock("@/components/shared", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/components/shared")>()),
    DteRegistrationPanel: ({ fiscalMatchContext }: { fiscalMatchContext: unknown }) => {
        panel.context = fiscalMatchContext
        return null
    },
}))

describe("Step2_PurchaseDTE", () => {
    it("el monto ordena los candidatos del SII", () => {
        render(<Step2_PurchaseDTE dteData={{ type: "FACTURA" } as DTEData} setDteData={vi.fn()} total={1190} />)
        expect(panel.context).toMatchObject({ sii_code: 33, amount: 1190 })
    })
})

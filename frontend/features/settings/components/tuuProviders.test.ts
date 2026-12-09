import { describe, expect, it } from "vitest"
import type { PaymentTerminalProvider } from "@/features/treasury"

import { tuuAssignableProviders, tuuListedProviders, tuuSetupState } from "./tuuProviders"

function p(over: Partial<PaymentTerminalProvider>): PaymentTerminalProvider {
    return {
        id: 1, name: "Proveedor", provider_type: "MANUAL", supplier: 1, commission_expense_account: 1,
        commission_iva_account: 1, receivable_account: 1, bank_treasury_account: null, default_deposit_account: null,
        commission_product: null, has_api_key: false, masked_key: null, used_this_month: 0, is_active: true, ...over,
    }
}

describe("tuuSetupState", () => {
    it("distingue sin proveedores, sin key y listo", () => {
        expect(tuuSetupState([])).toBe("no-providers")
        expect(tuuSetupState([p({ is_active: false })])).toBe("no-providers")
        expect(tuuSetupState([p({})])).toBe("no-key")
        expect(tuuSetupState([p({ provider_type: "TUU" })])).toBe("no-key")
        expect(tuuSetupState([p({ provider_type: "TUU", has_api_key: true })])).toBe("ready")
    })
})

describe("proveedores TUU", () => {
    const all = [
        p({ id: 1 }),
        p({ id: 2, provider_type: "TUU" }),
        p({ id: 3, provider_type: "TUU", has_api_key: true }),
        p({ id: 4, provider_type: "TRANSBANK" }),
        p({ id: 5, is_active: false }),
    ]

    it("lista los TUU activos", () => {
        expect(tuuListedProviders(all).map((x) => x.id)).toEqual([2, 3])
    })

    it("ofrece asociar solo a activos sin key de tipo Manual o TUU", () => {
        expect(tuuAssignableProviders(all).map((x) => x.id)).toEqual([1, 2])
    })
})

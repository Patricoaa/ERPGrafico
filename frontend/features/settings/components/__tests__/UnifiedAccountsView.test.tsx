import { beforeEach, describe, expect, it, vi } from "vitest"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ReactNode } from "react"

const mocks = vi.hoisted(() => ({ update: vi.fn(), populate: vi.fn(), settings: {} as Record<string, unknown> }))

const hook = () => ({ settings: mocks.settings, isLoading: false, updateSettings: mocks.update })
vi.mock("@/features/settings/hooks/useSalesSettings", () => ({ useSalesSettings: () => hook() }))
vi.mock("@/features/settings/hooks/useBillingSettings", () => ({ useBillingSettings: () => hook() }))
vi.mock("@/features/settings/hooks/useInventorySettings", () => ({ useInventorySettings: () => hook() }))
vi.mock("@/features/settings/hooks/useTreasurySettings", () => ({ useTreasurySettings: () => hook() }))
vi.mock("@/features/settings/hooks/usePartnerSettings", () => ({ usePartnerSettings: () => hook() }))
const accounting = vi.hoisted(() => ({ value: undefined as unknown }))
vi.mock("@/features/settings/hooks/useAccountingSettings", () => ({
    useAccountingSettings: () => accounting.value,
}))
vi.mock("@/features/settings/api/settingsApi", () => ({ settingsApi: { populateIfrsChart: mocks.populate } }))
vi.mock("@/hooks/useUnsavedChangesGuard", () => ({ useUnsavedChangesGuard: vi.fn() }))
vi.mock("@/components/selectors/AccountSelector", () => ({
    AccountSelector: (p: { ariaLabel?: string; variant?: string; onChange: (v: string) => void }) => (
        <button type="button" data-selector={p.variant} aria-label={p.ariaLabel} onClick={() => p.onChange("9")}>cuenta</button>
    ),
}))
vi.mock("@/components/ui/select", () => ({
    Select: ({ value, onValueChange, children }: { value: string; onValueChange: (v: string) => void; children: ReactNode }) => (
        <select value={value} onChange={(e) => onValueChange(e.target.value)}>{children}</select>
    ),
    SelectTrigger: () => null,
    SelectValue: () => null,
    SelectContent: ({ children }: { children: ReactNode }) => <>{children}</>,
    SelectItem: ({ value, children }: { value: string; children: ReactNode }) => <option value={value}>{children}</option>,
}))

import { UnifiedAccountsView } from "../UnifiedAccountsView"
import { billingAccountsSchema } from "../../schemas/billing"
import { hrSchema } from "../../schemas/hr"
import { inventoryAccountsSchema } from "../../schemas/inventory"
import { partnerAccountsSchema } from "../../schemas/partner"
import { purchasingSchema } from "../../schemas/purchasing"
import { salesAccountsSchema } from "../../schemas/sales"
import { taxSchema } from "../../schemas/tax"
import { treasurySchema } from "../../schemas/treasury"

// Estos dos campos del esquema de impuestos no tienen control en pantalla (ni lo tenían antes).
const WITHOUT_ROW = ["loan_retention_account", "ila_tax_account"]

const STRUCTURE = {
    hierarchy_levels: 4, code_separator: ".", asset_prefix: "1", liability_prefix: "2",
    equity_prefix: "3", income_prefix: "4", expense_prefix: "5",
}

beforeEach(() => {
    vi.clearAllMocks()
    mocks.settings = {}
    accounting.value = {
        purchasing: {}, hr: {}, tax: undefined, structure: STRUCTURE, isLoading: false, updateSettings: mocks.update,
    }
})

describe("UnifiedAccountsView · mapeos", () => {
    it.each([
        ["ventas", salesAccountsSchema, 4, 2],
        ["facturacion", billingAccountsSchema, 4, 2],
        ["compras", purchasingSchema, 4, 1],
        ["inventario", inventoryAccountsSchema, 10, 4],
        ["tesoreria", treasurySchema, 28, 7],
        ["rrhh", hrSchema, 5, 1],
        ["socios", partnerAccountsSchema, 8, 3],
        ["impuestos", taxSchema, 9, 2],
    ] as const)("%s: una fila por cuenta y cada una guarda su campo", async (tab, schema, rows, sections) => {
        render(<UnifiedAccountsView activeTab={tab} />)
        const selectors = screen.getAllByRole("button", { name: /./ }).filter((b) => b.dataset.selector === "inline")
        expect(selectors).toHaveLength(rows)
        expect(screen.getAllByRole("listitem")).toHaveLength(rows)
        expect(screen.getAllByRole("heading")).toHaveLength(sections)
        for (const selector of selectors) await userEvent.click(selector)
        const expected = Object.fromEntries(Object.keys(schema.shape).filter((key) => !WITHOUT_ROW.includes(key)).map((key) => [key, "9"]))
        await waitFor(() => expect(mocks.update).toHaveBeenLastCalledWith(expect.objectContaining(expected)), { timeout: 4000 })
    }, 30000)
})

describe("UnifiedAccountsView · estructura", () => {
    it("muestra la vista previa y guarda el separador", async () => {
        render(<UnifiedAccountsView activeTab="estructura" />)
        expect(screen.getByText("1.1.01.01")).toBeInTheDocument()
        const [, separator] = screen.getAllByRole("combobox")
        await userEvent.selectOptions(separator, "-")
        expect(screen.getByText("1-1-01-01")).toBeInTheDocument()
        await waitFor(() => expect(mocks.update).toHaveBeenCalledWith({ ...STRUCTURE, code_separator: "-" }), { timeout: 4000 })
        for (const name of ["Activos", "Pasivos", "Patrimonio", "Ingresos", "Gastos"]) {
            expect(screen.getByRole("textbox", { name: `Prefijo de ${name}` })).toBeInTheDocument()
        }
    })

    it("poblar el plan IFRS pide confirmación", async () => {
        mocks.populate.mockRejectedValue(new Error("x"))
        render(<UnifiedAccountsView activeTab="estructura" />)
        await userEvent.click(screen.getByRole("button", { name: "Poblar Plan de Cuentas IFRS" }))
        expect(mocks.populate).not.toHaveBeenCalled()
        const dialog = await screen.findByRole("alertdialog").catch(() => screen.findByRole("dialog"))
        await userEvent.click(within(dialog).getByRole("button", { name: "Cargar Plan IFRS" }))
        expect(mocks.populate).toHaveBeenCalled()
    })
})

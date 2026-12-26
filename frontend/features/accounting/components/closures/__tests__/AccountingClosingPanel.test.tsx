import { render, screen, act, within } from "@testing-library/react"
import { vi, describe, it, expect, beforeEach } from "vitest"
import React from "react"

import { AccountingClosingPanel } from "../AccountingClosingPanel"
import type { ClosingMonth } from "../../../utils/closureModel"
import type { AccountingPeriod } from "../../../types"
import type { AccountingPeriodStatus, PendingDocument } from "../../../api/accountingApi"

global.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
}

const m = vi.hoisted(() => ({
    status: null as unknown,
    isLoading: false,
    error: null as unknown,
    refetch: vi.fn(),
    openEntity: vi.fn(),
    tabs: [] as Array<{ key: string; active: boolean }>,
}))

vi.mock("../../../hooks/useAccountingPeriodStatus", () => ({
    useAccountingPeriodStatus: () => ({
        status: m.status,
        isLoading: m.isLoading,
        isFetching: m.isLoading,
        error: m.error,
        refetch: m.refetch,
    }),
}))

vi.mock("@/components/providers/GlobalModalProvider", () => ({
    useGlobalModals: () => ({ openEntity: m.openEntity, tabs: m.tabs }),
}))

vi.mock("@/features/tax", () => ({ deriveF29Phase: () => "prior" }))

/** Radix blocks pointer events on <body> while a dialog is open; call the React onClick directly. */
async function press(el: Element | null) {
    if (!el) throw new Error("press() received a null element")
    const props = Object.entries(el).find(([k]) => k.startsWith("__reactProps"))?.[1] as
        | { onClick?: (e: unknown) => unknown }
        | undefined
    await act(async () => {
        if (props?.onClick) {
            await props.onClick({ preventDefault() {}, stopPropagation() {} })
        } else {
            el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }))
        }
    })
}

function buttonByText(text: RegExp) {
    return screen.getAllByRole("button").find(b => text.test(b.textContent ?? "")) ?? null
}

function docs(n: number, prefix: string): PendingDocument[] {
    return Array.from({ length: n }, (_, i) => ({
        id: i + 1,
        label: `${prefix} ${i + 1}`,
        amount: "1000",
        date: "2026-10-05",
    }))
}

function makeStatus(overrides: Partial<AccountingPeriodStatus> = {}): AccountingPeriodStatus {
    return {
        tax_period_id: 9,
        draft_entries: [],
        draft_invoices: [],
        unposted_payrolls: [],
        unconfirmed_statements: [],
        period_exists: true,
        period_status: "OPEN",
        tax_period_closed: false,
        draft_entries_count: 0,
        draft_invoices_count: 0,
        payroll_count: 1,
        payroll_posted_count: 1,
        reconciliation_count: 1,
        reconciliation_confirmed_count: 1,
        is_fully_closable: false,
        ...overrides,
    }
}

const onOpenDeclaration = vi.fn()

function closing(acct: Partial<AccountingPeriod> | null = { id: 3, status: "OPEN" }): ClosingMonth {
    return { month: 10, tax: null, acct: acct as AccountingPeriod | null, draft_entries_count: 0, draft_invoices_count: 0 }
}

function panel(month: ClosingMonth = closing()) {
    return (
        <AccountingClosingPanel
            year={2026}
            closing={month}
            isBusy={false}
            onCreatePeriod={vi.fn()}
            onClose={vi.fn()}
            onReopen={vi.fn()}
            onOpenDeclaration={onOpenDeclaration}
        />
    )
}

const closeButton = () => screen.getByRole("button", { name: /Cerrar período contable/ })

beforeEach(() => {
    m.status = makeStatus()
    m.isLoading = false
    m.error = null
    m.refetch.mockReset()
    m.openEntity.mockReset()
    onOpenDeclaration.mockReset()
    m.tabs = []
})

describe("AccountingClosingPanel", () => {
    it("groups the items in Obligatorios and Sugeridos", () => {
        render(panel())
        const required = screen.getByRole("region", { name: "Obligatorios" })
        const suggested = screen.getByRole("region", { name: "Sugeridos" })

        expect(within(required).getByText("Período tributario (F29) cerrado")).toBeInTheDocument()
        expect(within(required).getByText("Sin asientos en borrador")).toBeInTheDocument()
        expect(within(required).getByText("Sin facturas en borrador")).toBeInTheDocument()
        expect(within(suggested).getByText("Nóminas del mes contabilizadas")).toBeInTheDocument()
        expect(within(suggested).getByText("Conciliaciones bancarias confirmadas")).toBeInTheDocument()
    })

    it("gates the close button on F29 closed, no draft entries and no draft invoices", () => {
        m.status = makeStatus({ tax_period_closed: true })
        const { rerender } = render(panel())
        expect(closeButton()).not.toBeDisabled()

        m.status = makeStatus({ tax_period_closed: true, draft_entries_count: 1, draft_entries: docs(1, "Asiento") })
        rerender(panel())
        expect(closeButton()).toBeDisabled()

        m.status = makeStatus({ tax_period_closed: true, draft_invoices_count: 3, draft_invoices: docs(3, "Factura") })
        rerender(panel())
        expect(closeButton()).toBeDisabled()
    })

    it("expands an item with pendientes and opens each document with openEntity", async () => {
        m.status = makeStatus({ draft_entries_count: 2, draft_entries: docs(2, "Asiento") })
        render(panel())
        expect(screen.queryByText("Asiento 1")).not.toBeInTheDocument()

        await press(buttonByText(/Ver 2 pendientes/))
        await press(buttonByText(/Asiento 2/))
        expect(m.openEntity).toHaveBeenCalledWith("accounting.journalentry", 2)
    })

    it.each([
        ["draft_invoices", "draft_invoices_count", "billing.invoice"],
        ["unposted_payrolls", "payroll_count", "hr.payroll"],
        ["unconfirmed_statements", "reconciliation_count", "treasury.bankstatement"],
    ] as const)("opens %s rows with the %s registry label", async (listKey, countKey, label) => {
        m.status = makeStatus({
            [listKey]: docs(1, "Documento"),
            [countKey]: countKey === "draft_invoices_count" ? 1 : 2,
        })
        render(panel())
        await press(buttonByText(/Ver 1 pendiente/))
        await press(buttonByText(/Documento 1/))
        expect(m.openEntity).toHaveBeenCalledWith(label, 1)
    })

    it("links to the full list when there are more pendientes than listed", async () => {
        m.status = makeStatus({ draft_entries_count: 55, draft_entries: docs(50, "Asiento") })
        render(panel())
        await press(buttonByText(/Ver 55 pendientes/))

        expect(screen.getByRole("link", { name: /y 5 más/ })).toHaveAttribute("href", "/accounting/entries")
    })

    it("asks the page to open the F29 wizard", async () => {
        render(panel())
        await press(buttonByText(/Abrir F29/))
        expect(onOpenDeclaration).toHaveBeenCalledTimes(1)
    })

    it("refetches when a document tab closes and keeps the expansion", async () => {
        m.status = makeStatus({ draft_entries_count: 1, draft_entries: docs(1, "Asiento") })
        const { rerender } = render(panel())
        await press(buttonByText(/Ver 1 pendiente/))

        m.tabs = [{ key: "accounting.journalentry:1", active: true }]
        rerender(panel())
        expect(m.refetch).not.toHaveBeenCalled()

        m.tabs = []
        rerender(panel())
        expect(m.refetch).toHaveBeenCalledTimes(1)
        expect(screen.getByText("Asiento 1")).toBeInTheDocument()
    })

    it("offers to start the period when there is none", () => {
        render(panel(closing(null)))
        expect(screen.getByRole("button", { name: /Iniciar período/ })).toBeInTheDocument()
        expect(screen.queryByRole("region", { name: "Obligatorios" })).not.toBeInTheDocument()
    })

    it("allows reopening while the F29 is closed (reopen order: accounting first)", () => {
        render(panel(closing({ id: 3, status: "CLOSED", tax_period_id: 9, tax_period_status: "CLOSED" })))
        expect(screen.getByRole("button", { name: /Reabrir período contable/ })).toBeEnabled()
    })

    it("offers a CTA to the list when there are no payrolls or bank statements", () => {
        m.status = makeStatus({ payroll_count: 0, payroll_posted_count: 0, reconciliation_count: 0, reconciliation_confirmed_count: 0 })
        render(panel())
        const payroll = screen.getByRole("link", { name: "Ir a liquidaciones de sueldo" })
        const statements = screen.getByRole("link", { name: "Ir a conciliaciones" })
        expect(payroll.getAttribute("href")).toBeTruthy()
        expect(statements.getAttribute("href")).toBeTruthy()
    })

    it("shows a loading state", () => {
        m.status = null
        m.isLoading = true
        render(panel())
        const shell = screen.getByLabelText(/Verificando estado del período/)
        expect(shell).toHaveTextContent("Sin asientos en borrador")
        expect(shell).not.toHaveTextContent("Resuelve los obligatorios")
        expect(closeButton()).toBeDisabled()
    })

    it("shows an error state with retry", async () => {
        m.status = null
        m.error = new Error("boom")
        render(panel())
        expect(screen.getByText(/No se pudo obtener el estado del período/)).toBeInTheDocument()
        await press(buttonByText(/Reintentar/))
        expect(m.refetch).toHaveBeenCalledTimes(1)
    })

    it("lists the fiscal reconciliation in Sugeridos with a link, without gating the close button", () => {
        m.status = makeStatus({ tax_period_closed: true, fiscal_mismatches: { count: 3 } })
        render(panel())
        const suggested = screen.getByRole("region", { name: "Sugeridos" })
        expect(within(suggested).getByText("Cuadre sin diferencias")).toBeInTheDocument()
        expect(suggested).toHaveTextContent("3 diferencia(s) con TUU o el SII")
        expect(within(suggested).getByRole("link", { name: /Ir al cuadre/ })).toHaveAttribute("href", "/accounting/rcv/cuadre?direction=all&status=attention&date_from=2026-10-01&date_to=2026-10-31")
        expect(closeButton()).not.toBeDisabled()
    })

    it("treats a missing fiscal_mismatches as zero differences", () => {
        render(panel())
        const suggested = screen.getByRole("region", { name: "Sugeridos" })
        expect(within(suggested).getByText("Cuadre sin diferencias")).toBeInTheDocument()
        expect(within(suggested).queryByRole("link", { name: /Ir al cuadre/ })).toBeNull()
    })
})

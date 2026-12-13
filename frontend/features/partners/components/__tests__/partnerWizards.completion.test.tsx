import React from "react"
import { act, fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { ProfitDistribution } from "@/features/contacts"
import { CreateDistributionWizard } from "../CreateDistributionWizard"
import { MassPaymentWizard } from "../MassPaymentWizard"
import { MobilizeEarningsWizard } from "../MobilizeEarningsWizard"

const m = vi.hoisted(() => ({
    // Stable: a new array on every render loops the wizards' effects.
    none: [] as never[],
    massPayment: vi.fn(),
    mobilize: vi.fn(),
    approve: vi.fn(),
    execute: vi.fn(),
}))

// The real GenericWizard, opened on its last step with every step valid: only the completion
// path (submit -> onComplete) is under test, not the forms of the earlier steps.
vi.mock("@/components/shared", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@/components/shared")>()
    return {
        ...actual,
        GenericWizard: (p: React.ComponentProps<typeof actual.GenericWizard>) => (
            <actual.GenericWizard
                {...p}
                initialStep={p.steps.length - 1}
                steps={p.steps.map((s) => ({ ...s, isValid: true, component: null }))}
            />
        ),
    }
})
vi.mock("@/features/accounting", () => ({ useFiscalYears: () => ({ fiscalYears: m.none }) }))
vi.mock("@/features/settings", () => ({ useTreasuryAccounts: () => ({ data: m.none }) }))
vi.mock("@/features/contacts", () => ({ usePartners: () => ({ partners: m.none }) }))
vi.mock("../../hooks", () => ({
    useProfitDistributionMutations: () => ({
        massPayment: { mutateAsync: m.massPayment },
        approve: { mutateAsync: m.approve },
        execute: { mutateAsync: m.execute },
        create: {}, update: {}, recalculate: {}, updateLines: {},
    }),
    usePartnerMutations: () => ({ mobilizeRetainedEarnings: { mutateAsync: m.mobilize } }),
}))

const tick = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 100)))
const confirm = async (name: string) => {
    await tick()
    fireEvent.click(await screen.findByRole("button", { name }))
    await tick()
}
const fail = async () => {
    throw new Error("400")
}

const resolution = {
    id: 1, status: "DRAFT", lines: [], net_result: "100", resolution_date: "2026-01-01", is_profit: true, fiscal_year: 2025,
} as unknown as ProfitDistribution

beforeEach(() => {
    for (const fn of [m.massPayment, m.mobilize, m.approve, m.execute]) fn.mockReset()
})

describe("MassPaymentWizard al confirmar", { timeout: 30_000 }, () => {
    async function submit() {
        const onOpenChange = vi.fn()
        render(<MassPaymentWizard open onOpenChange={onOpenChange} resolution={resolution} />)
        await confirm("Firmar y Transferir")
        expect(m.massPayment).toHaveBeenCalled()
        return onOpenChange
    }

    it("sigue abierto si el pago falla", async () => {
        m.massPayment.mockImplementation(fail)
        expect(await submit()).not.toHaveBeenCalled()
    })

    it("tras pagar muestra «Pago completado»", async () => {
        m.massPayment.mockResolvedValue({})
        expect(await submit()).not.toHaveBeenCalled()
        expect(screen.getByText("Pago completado")).toBeInTheDocument()
    })
})

describe("MobilizeEarningsWizard al confirmar", { timeout: 30_000 }, () => {
    it("sigue abierto si la movilización falla", async () => {
        m.mobilize.mockImplementation(fail)
        const onOpenChange = vi.fn()
        render(<MobilizeEarningsWizard open onOpenChange={onOpenChange} />)
        await confirm("Finalizar")
        expect(m.mobilize).toHaveBeenCalled()
        expect(onOpenChange).not.toHaveBeenCalled()
    })
})

describe("CreateDistributionWizard al confirmar", { timeout: 30_000 }, () => {
    async function submit() {
        const onOpenChange = vi.fn()
        render(<CreateDistributionWizard open onOpenChange={onOpenChange} initialResolution={resolution} />)
        await confirm("Ejecutar Contabilidad")
        expect(m.approve).toHaveBeenCalled()
        return onOpenChange
    }

    it("sigue abierto si la ejecución falla", async () => {
        m.approve.mockImplementation(fail)
        expect(await submit()).not.toHaveBeenCalled()
    })

    it("tras ejecutar muestra la pantalla final", async () => {
        m.approve.mockResolvedValue({})
        m.execute.mockResolvedValue({})
        expect(await submit()).not.toHaveBeenCalled()
        expect(screen.getByText("Ejecución completada")).toBeInTheDocument()
    })
})

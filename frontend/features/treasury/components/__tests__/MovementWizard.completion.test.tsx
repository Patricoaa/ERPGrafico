import React from "react"
import { act, fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { MovementWizard } from "../MovementWizard"

const m = vi.hoisted(() => ({ checkPeriodClosed: vi.fn() }))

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
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }))
vi.mock("@/features/accounting", () => ({ accountingApi: { checkPeriodClosed: m.checkPeriodClosed } }))
vi.mock("@/hooks/useServerDate", () => ({ useServerDate: () => ({ dateString: "2026-11-10" }) }))
vi.mock("@/hooks/usePeriodValidation", () => ({ usePeriodValidation: () => ({ validatePeriod: vi.fn() }) }))

const tick = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 100)))
const confirm = async (name: string) => {
    await tick()
    fireEvent.click(await screen.findByRole("button", { name }))
    await tick()
}
const fail = async () => {
    throw new Error("400")
}

async function submit(onComplete: () => Promise<void>) {
    const onOpenChange = vi.fn()
    render(<MovementWizard open onOpenChange={onOpenChange} context="treasury" onComplete={onComplete} onCancel={vi.fn()} />)
    await confirm("Confirmar y Registrar")
    return onOpenChange
}

describe("MovementWizard al confirmar", { timeout: 30_000 }, () => {
    beforeEach(() => {
        m.checkPeriodClosed.mockReset()
        m.checkPeriodClosed.mockResolvedValue({ is_closed: false })
    })

    it("se cierra al registrar", async () => {
        expect(await submit(vi.fn(async () => {}))).toHaveBeenCalledWith(false)
    })

    it("sigue abierto si el registro falla", async () => {
        expect(await submit(fail)).not.toHaveBeenCalled()
    })

    it("sigue abierto si el periodo está cerrado", async () => {
        m.checkPeriodClosed.mockResolvedValue({ is_closed: true })
        const onComplete = vi.fn(async () => {})
        expect(await submit(onComplete)).not.toHaveBeenCalled()
        expect(onComplete).not.toHaveBeenCalled()
    })
})

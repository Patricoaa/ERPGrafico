import React from "react"
import { act, fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { FiscalYearClosingWizard } from "../FiscalYearClosingWizard"
import { NewFiscalYearWizard } from "../NewFiscalYearWizard"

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
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock("@/hooks/useServerDate", () => ({ useServerDate: () => ({ year: 2026 }) }))

const tick = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 100)))
const confirm = async (name: string) => {
    await tick()
    fireEvent.click(await screen.findByRole("button", { name }))
    await tick()
}
const fail = async () => {
    throw new Error("400")
}

describe("NewFiscalYearWizard al confirmar", { timeout: 30_000 }, () => {
    async function submit(created: boolean) {
        const onClose = vi.fn()
        const onConfirm = vi.fn(async () => created)
        render(<NewFiscalYearWizard isOpen onClose={onClose} onConfirm={onConfirm} isLoading={false} existingYears={[]} hasOpenPeriods={false} />)
        await confirm("Crear Periodo Enero")
        expect(onConfirm).toHaveBeenCalled()
        return onClose
    }

    it("sigue abierto si la creación falla", async () => {
        expect(await submit(false)).not.toHaveBeenCalled()
    })

    it("se cierra al crear", async () => {
        expect(await submit(true)).toHaveBeenCalled()
    })
})

describe("FiscalYearClosingWizard al confirmar", { timeout: 30_000 }, () => {
    async function submit(onConfirm: () => Promise<void>) {
        const onClose = vi.fn()
        render(<FiscalYearClosingWizard isOpen onClose={onClose} onConfirm={onConfirm} year={2025} preview={null} isLoading={false} />)
        await confirm("Ejecutar Cierre Definitivo")
        return onClose
    }

    it("si el cierre falla se queda en la confirmación", async () => {
        expect(await submit(fail)).not.toHaveBeenCalled()
        expect(screen.getByRole("button", { name: "Ejecutar Cierre Definitivo" })).toBeInTheDocument()
    })

    it("tras cerrar muestra la pantalla de éxito", async () => {
        expect(await submit(async () => {})).not.toHaveBeenCalled()
        expect(screen.getByText("Ejercicio 2025 cerrado")).toBeInTheDocument()
    })
})

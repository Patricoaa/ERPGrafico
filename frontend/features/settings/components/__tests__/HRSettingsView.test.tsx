import { beforeEach, describe, expect, it, vi } from "vitest"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

const mocks = vi.hoisted(() => ({ remove: vi.fn(), hr: {} as Record<string, unknown> }))
mocks.hr = {
    settings: undefined, afps: [{ id: 1, name: "Habitat", percentage: "11.27", account: null }], isLoading: false,
    updateSettings: vi.fn(), createAfp: vi.fn(), updateAfp: vi.fn(), deleteAfp: mocks.remove, refetch: vi.fn(),
}
vi.mock("@/features/hr", () => ({ useHrSettings: () => mocks.hr }))
vi.mock("../../hooks/useHrSettings", () => ({ useHrSettings: () => mocks.hr }))
vi.mock("@/features/settings/hooks/useHrSettings", () => ({ useHrSettings: () => mocks.hr }))
vi.mock("@/hooks/useUnsavedChangesGuard", () => ({ useUnsavedChangesGuard: vi.fn() }))
vi.mock("@/components/selectors/AccountSelector", () => ({ AccountSelector: () => null }))

import { HRSettingsView } from "../HRSettingsView"

beforeEach(() => vi.clearAllMocks())

describe("HRSettingsView · previsión", () => {
    it("las acciones de una AFP son botones de icono con nombre, sin borde", () => {
        render(<HRSettingsView activeTab="previsional" />)
        for (const name of ["Configurar Habitat", "Eliminar Habitat"]) {
            const button = screen.getByRole("button", { name })
            expect(button.textContent).toBe("")
            expect(button.className).not.toContain("border-2")
        }
    })

    it("la comisión queda centrada en la fila", () => {
        render(<HRSettingsView activeTab="previsional" />)
        expect(screen.getByRole("listitem").className).toContain("[&>div]:items-center")
    })

    it("el pie del modal no dibuja una segunda línea", async () => {
        render(<HRSettingsView activeTab="previsional" />)
        await userEvent.click(screen.getByRole("button", { name: "Configurar Habitat" }))
        const submit = await screen.findByRole("button", { name: /Guardar Institución/i })
        expect(submit.parentElement?.className).not.toContain("border-t")
    })
})

describe("HRSettingsView · indicadores", () => {
    it("carga los datos que llegan después sin actualizar otro componente durante el render", async () => {
        const error = vi.spyOn(console, "error")
        const view = render(<HRSettingsView activeTab="global" />)
        mocks.hr.settings = { uf_current_value: "38000", utm_current_value: "66000", min_wage_value: "", loan_deduction_cap_percent: "20" }
        view.rerender(<HRSettingsView activeTab="global" />)
        const value = (name: string) => (screen.getByRole("spinbutton", { name }) as HTMLInputElement).value
        await waitFor(() => expect(value("Valor UF actual en pesos")).toBe("38000"))
        expect(value("Sueldo mínimo en pesos")).toBe("500000")
        expect(value("Tope de descuentos porcentual")).toBe("20")
        expect(error.mock.calls.flat().join(" ")).not.toContain("while rendering a different component")
        error.mockRestore()
        mocks.hr.settings = undefined
    })
})

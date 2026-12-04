import { beforeEach, describe, expect, it, vi } from "vitest"
import { render, screen } from "@testing-library/react"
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

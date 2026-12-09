import { describe, expect, it, vi } from "vitest"
import { render, screen } from "@testing-library/react"

const updateSettings = vi.fn()
const captured = vi.hoisted(() => ({ onSave: undefined as undefined | ((values: unknown) => Promise<void>), values: undefined as unknown }))

vi.mock("@/features/accounting", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/accounting")>(),
    useRcvSettings: () => ({
        settings: { company_rut: "11.111.111-1", enabled: true, fiscal_match_start_date: "2026-10-01", terminal_match_window_minutes: 15 },
        isLoading: false, isError: false, refetch: vi.fn(),
    }),
    useUpdateRcvSettings: () => ({ updateSettings, isUpdating: false }),
}))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: () => true }) }))
vi.mock("@/hooks/useAutoSaveForm", () => ({
    useAutoSaveForm: ({ form, onSave }: { form: { getValues: () => unknown }; onSave: (values: unknown) => Promise<void> }) => {
        captured.onSave = onSave
        captured.values = form.getValues()
        return { status: "idle", invalidReason: null, lastSavedAt: null, retry: vi.fn() }
    },
}))
vi.mock("@/hooks/useUnsavedChangesGuard", () => ({ useUnsavedChangesGuard: vi.fn() }))

import { FiscalMatchSettingsView } from "../FiscalMatchSettingsView"

describe("FiscalMatchSettingsView", () => {
    it("muestra el Cuadre y autoguarda solo sus dos campos", async () => {
        render(<FiscalMatchSettingsView />)
        expect(screen.getByRole("heading", { name: "Cuadre" })).toBeTruthy()
        const input = screen.getByRole("spinbutton", { name: "Ventana del cuadre TUU en minutos" }) as HTMLInputElement
        expect(input.value).toBe("15")

        await captured.onSave?.(captured.values)
        expect(updateSettings).toHaveBeenCalledWith({ fiscal_match_start_date: "2026-10-01", terminal_match_window_minutes: 15 })
    })
})

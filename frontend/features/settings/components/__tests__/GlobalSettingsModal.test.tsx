import { describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"

vi.mock("../CompanySettingsView", () => ({ CompanySettingsView: () => null }))
vi.mock("../DocumentSettingsView", () => ({ DocumentSettingsView: () => null }))
vi.mock("../UnifiedAccountsView", () => ({ UnifiedAccountsView: () => null }))
vi.mock("@/features/workflow", () => ({ WorkflowSettings: () => null }))
vi.mock("../RcvSettingsView", () => ({ RcvSettingsView: () => <p>vista SimpleAPI</p> }))
vi.mock("../TuuSettingsView", () => ({
    TuuSettingsView: ({ onNavigate }: { onNavigate?: () => void }) => (
        <button type="button" onClick={onNavigate}>vista TUU</button>
    ),
}))

import { GlobalSettingsModal } from "../GlobalSettingsModal"

describe("GlobalSettingsModal · Integraciones", () => {
    it("ofrece SimpleAPI y TUU en el riel", () => {
        render(<GlobalSettingsModal onOpenChange={vi.fn()} initialSection="integrations_simpleapi" />)
        expect(screen.getByText("Integraciones")).toBeTruthy()
        expect(screen.getByText("SimpleAPI")).toBeTruthy()
        expect(screen.getByText("TUU")).toBeTruthy()
        expect(screen.getByText("vista SimpleAPI")).toBeTruthy()
    })

    it("al seguir un enlace de TUU se cierra", () => {
        const onOpenChange = vi.fn()
        render(<GlobalSettingsModal onOpenChange={onOpenChange} initialSection="integrations_tuu" />)
        fireEvent.click(screen.getByRole("button", { name: "vista TUU" }))
        expect(onOpenChange).toHaveBeenCalledWith(false)
    })
})

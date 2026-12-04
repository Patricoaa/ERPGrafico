import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { AutoSaveStatus } from "@/hooks/useAutoSaveForm"

import {
    SettingsSaveHeaderBadge,
    SettingsSaveStatusProvider,
    useSettingsSaveStatus,
} from "../SettingsSaveStatus"

function Consumer({ status, retry }: { status: AutoSaveStatus; retry: () => void }) {
    // Fresh object on every render, like the views do with their destructured values.
    useSettingsSaveStatus({ status, invalidReason: null, lastSavedAt: null, retry })
    return null
}

function renderWithStatus(status: AutoSaveStatus, retry: () => void) {
    return (
        <SettingsSaveStatusProvider>
            <Consumer status={status} retry={retry} />
            <SettingsSaveHeaderBadge />
        </SettingsSaveStatusProvider>
    )
}

describe("SettingsSaveStatus", () => {
    it("publishes the consumer status to the header badge without render loops", () => {
        const retry = vi.fn()
        const { rerender } = render(renderWithStatus("saving", retry))

        expect(screen.getByText("Guardando…")).toBeTruthy()

        rerender(renderWithStatus("error", retry))

        expect(screen.getByText("Error al guardar")).toBeTruthy()
    })

    it("ignores consumers rendered without a provider", () => {
        const retry = vi.fn()

        expect(() => render(<Consumer status="error" retry={retry} />)).not.toThrow()
    })
})

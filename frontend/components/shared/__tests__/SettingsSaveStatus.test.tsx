import { act, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { AutoSaveStatus } from "@/hooks/useAutoSaveForm"

import { AutoSaveStatusBadge } from "../AutoSaveStatusBadge"
import {
    SettingsSaveBody,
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
            <SettingsSaveBody>vista</SettingsSaveBody>
        </SettingsSaveStatusProvider>
    )
}

describe("SettingsSaveStatus", () => {
    it("publishes the consumer status to the footer badge without render loops", () => {
        const retry = vi.fn()
        const { rerender } = render(renderWithStatus("saving", retry))

        expect(screen.getByText("Guardando…")).toBeTruthy()

        rerender(renderWithStatus("error", retry))

        expect(screen.getByText("Error al guardar")).toBeTruthy()
    })

    it("renders the badge below the view", () => {
        render(renderWithStatus("saving", vi.fn()))

        const view = screen.getByText("vista")
        const badge = screen.getByText("Guardando…")

        expect(view.compareDocumentPosition(badge) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    it("keeps the elapsed time since the last save up to date", () => {
        vi.useFakeTimers()
        render(<AutoSaveStatusBadge status="idle" lastSavedAt={new Date()} />)
        expect(screen.getByText("Guardado ahora")).toBeTruthy()

        act(() => {
            vi.advanceTimersByTime(10_000)
        })

        expect(screen.getByText("Guardado hace 10s")).toBeTruthy()
        vi.useRealTimers()
    })

    it("ignores consumers rendered without a provider", () => {
        const retry = vi.fn()

        expect(() => render(<Consumer status="error" retry={retry} />)).not.toThrow()
    })
})

import { beforeEach, describe, expect, it, vi } from "vitest"
import { render } from "@testing-library/react"

let pathname = "/settings"
const pageHeader = vi.fn()

vi.mock("next/navigation", () => ({ usePathname: () => pathname }))
vi.mock("@/components/shared", () => ({
    PageHeader: (props: { title: string }) => {
        pageHeader(props)
        return null
    },
}))
vi.mock("@/features/settings", () => ({
    useDebugToolsAccess: () => false,
    visibleSettingsTabs: (tabs: unknown[]) => tabs,
}))

import { SettingsHeader } from "../SettingsHeader"

const titleAt = (path: string) => {
    pathname = path
    pageHeader.mockClear()
    render(<SettingsHeader />)
    return (pageHeader.mock.calls.at(-1)?.[0] as { title: string }).title
}

/** P2-13: cada ruta de Ajustes se titula con lo que es (Nextcloud no es «SimpleAPI», Políticas no es «Flujos de Trabajo»). */
describe("SettingsHeader · títulos por ruta", () => {
    beforeEach(() => pageHeader.mockClear())

    it.each([
        ["/settings/integrations/simpleapi", "SimpleAPI"],
        ["/settings/integrations/tuu", "TUU"],
        ["/settings/integrations/nextcloud", "Nextcloud"],
        ["/settings/workflow/approvals", "Aprobaciones"],
        ["/settings/workflow/policies", "Políticas"],
        ["/settings/workflow/tasks", "Tareas Automáticas"],
        ["/settings/workflow/notifications", "Notificaciones"],
    ])("%s → %s", (path, title) => {
        expect(titleAt(path)).toBe(title)
    })
})

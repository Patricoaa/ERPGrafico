import { describe, expect, it, vi, beforeEach } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"

let pathname = "/accounting/ledger"
let searchParamsString = ""
const replace = vi.fn()
const pageHeader = vi.fn()

vi.mock("next/navigation", () => ({
    usePathname: () => pathname,
    useSearchParams: () => new URLSearchParams(searchParamsString),
    useRouter: () => ({ replace }),
}))
vi.mock("next/dynamic", () => ({
    default: () => function SettingsModalStub({ onOpenChange, initialSection }: { onOpenChange: (open: boolean) => void; initialSection?: string }) {
        return <button type="button" onClick={() => onOpenChange(false)}>cerrar {initialSection}</button>
    },
}))
vi.mock("@/hooks/useViewModePreference", () => ({
    useViewModePreference: () => ({ getViewModeUrl: (_label: string, url: string) => url }),
}))
vi.mock("@/components/shared", () => ({
    PageHeader: (props: { title: string; navigation: { activeValue: string; subActiveValue?: string } }) => {
        pageHeader(props)
        return null
    },
}))

import { getRcvSubTab } from "@/features/accounting/navigation"
import { AccountingHeader } from "../AccountingHeader"

function lastProps() {
    return pageHeader.mock.calls.at(-1)?.[0] as {
        title: string
        navigation: { activeValue: string; subActiveValue?: string; tabs: { value: string }[] }
    }
}

describe("AccountingHeader", () => {
    beforeEach(() => {
        pageHeader.mockClear()
        replace.mockClear()
        pathname = "/accounting/ledger"
        searchParamsString = ""
    })

    it("abre la configuración cuando un enlace agrega modal=settings, y vuelve a abrirla tras cerrarla", () => {
        pathname = "/accounting/rcv/cuadre"
        const view = render(<AccountingHeader />)
        expect(screen.queryByRole("button")).toBeNull()

        const open = () => {
            searchParamsString = "status=all&modal=settings&tab=cuadre"
            view.rerender(<AccountingHeader />)
        }
        open()
        fireEvent.click(screen.getByRole("button", { name: "cerrar cuadre" }))
        expect(screen.queryByRole("button")).toBeNull()
        expect(replace).toHaveBeenCalledWith("/accounting/rcv/cuadre?status=all", { scroll: false })

        searchParamsString = "status=all"
        view.rerender(<AccountingHeader />)
        open()
        expect(screen.getByRole("button", { name: "cerrar cuadre" })).toBeTruthy()
    })

    it("includes the RCV tab in the module rail", () => {
        render(<AccountingHeader />)
        expect(lastProps().navigation.tabs.map((t) => t.value)).toContain("rcv")
    })

    it.each([
        ["/accounting/rcv/purchases", "purchases"],
        ["/accounting/rcv/sales", "sales"],
        ["/accounting/rcv/imports", "imports"],
        ["/accounting/rcv", "purchases"],
    ])("marks the RCV sub-tab of %s as active and uses its title", (path, sub) => {
        pathname = path
        render(<AccountingHeader />)
        const props = lastProps()
        expect(props.navigation.activeValue).toBe("rcv")
        expect(props.navigation.subActiveValue).toBe(sub)
        expect(props.title).toBe(getRcvSubTab(sub)?.headerTitle)
    })

    it("does not crash when visiting former config routes", () => {
        pathname = "/accounting/settings/vat-rates"
        render(<AccountingHeader />)
        const props = lastProps()
        expect(props.title).toBe("Contabilidad")
    })
})

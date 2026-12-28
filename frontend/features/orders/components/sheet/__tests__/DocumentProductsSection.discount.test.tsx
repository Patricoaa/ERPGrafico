import { describe, expect, it, vi } from "vitest"
import { render, screen } from "@testing-library/react"
import { DocumentProductsSection } from "../DocumentProductsSection"
import type { OrderLine } from "../../../types"

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }))
vi.mock("@/components/providers/GlobalModalProvider", () => ({
    useGlobalModalActions: () => ({ openEntity: vi.fn() }),
}))

const line: OrderLine = {
    id: 1, product: 7, product_name: "Afiche", quantity: 2, price_unit: 1000,
    unit_price_net: 840, subtotal: 2142, subtotal_net: 1681,
}
const totals = { subtotal: 1681, tax: 319, total: 2000, paid: 0, pending: 2000 }

describe("descuentos en la ficha (ADR-0261)", () => {
    it("muestra el descuento de la línea y el global", () => {
        render(<DocumentProductsSection kind="sale" totals={{ ...totals, discount: 142 }}
            lines={[{ ...line, discount_percentage: "10.00", discount_amount: "238" }]} />)
        expect(screen.getByText("Dto. (IVA incl.)")).toBeInTheDocument()
        expect(screen.getByText(/238/)).toHaveTextContent(/10\s?% · −\$\s?238/)
        expect(screen.getByText("Descuento global (IVA incl.)")).toBeInTheDocument()
        expect(screen.getByText(/142/)).toBeInTheDocument()
    })

    it.each(["sale", "saleInvoice"] as const)("sin descuentos no agrega columna ni fila (%s)", (kind) => {
        render(<DocumentProductsSection kind={kind} totals={totals}
            lines={[{ ...line, discount_percentage: "0.00", discount_amount: "0" }]} />)
        expect(screen.queryByText(/Dto\.|Descuento/)).not.toBeInTheDocument()
    })
})

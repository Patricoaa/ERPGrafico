import { useState, type ComponentProps } from "react"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { Cart } from "../Cart"
import type { CartItem } from "../../types"

vi.mock("@/hooks/useVatRate", () => ({ useVatRate: () => ({ rate: 19, multiplier: 1.19 }) }))
vi.mock("@/features/settings", () => ({ useSalesSettings: () => ({ canApplyLineDiscount: true, canApplyGlobalDiscount: true }) }))
const touch = vi.hoisted(() => ({ on: false }))
vi.mock("@/hooks/useTouchMode", () => ({ useTouchMode: () => ({ isTouchMode: touch.on }) }))

const line = (over: Partial<CartItem>): CartItem => ({
    id: 1, code: "P1", name: "Resma", cartItemId: "a", qty: 3, uom: 1, uom_name: "Unidad", product_type: "STORABLE", track_inventory: true,
    unit_price_net: 840, unit_price_gross: 1000, total_net: 2520, total_gross: 3000, ...over,
} as CartItem)
const resma = line({})
const corchetera = line({ id: 2, name: "Corchetera", cartItemId: "b", qty: 6, total_gross: 6000 })

type Props = ComponentProps<typeof Cart>
const base = (): Props => ({
    items: [resma, corchetera], products: [], uoms: [], limits: {}, totals: { total_gross: 9000, total_net: 7563, total_tax: 1437 },
    loading: false, canQuickSale: { allowed: true, reason: "" }, onItemQuantityChange: vi.fn(), onItemUomChange: vi.fn(),
    onItemRemove: vi.fn(), onOpenNumpad: vi.fn(), onQuickSale: vi.fn(), onConfirmSale: vi.fn(), onHandoff: vi.fn(),
})
const button = (name: string | RegExp) => screen.getByRole("button", { name })

beforeEach(() => { touch.on = false })

describe("Cart", () => {
    it("es una lista con nombre y cada control dice a qué producto pertenece", () => {
        render(<Cart {...base()} />)
        const lines = within(screen.getByRole("region", { name: "Carrito" })).getAllByRole("listitem")
        expect(lines).toHaveLength(2)
        for (const name of ["Resma", "Corchetera"]) {
            expect(screen.getByRole("textbox", { name: `Cantidad de ${name}` })).toBeTruthy()
            expect(button(`Agregar uno de ${name}`)).toBeTruthy()
            expect(button(`Opciones de ${name}`)).toBeTruthy()
            expect(button(`Quitar ${name} del carrito`)).toBeTruthy()
        }
    })

    it("pedir más del stock lleva a la línea desde los dos botones y se corrige ahí", () => {
        const props = { ...base(), limits: { cart_b: 4 } }
        render(<Cart {...props} />)
        const fix = button("Dejar en 4")
        for (const name of [/Venta rápida/, /Configurar pedido/]) {
            const blocked = button(name)
            expect(document.getElementById(blocked.getAttribute("aria-describedby") ?? "")?.textContent).toBe("Solo hay 4 disponibles.")
            fireEvent.click(blocked)
            expect(document.activeElement).toBe(fix)
        }
        expect(props.onQuickSale).not.toHaveBeenCalled()
        expect(props.onConfirmSale).not.toHaveBeenCalled()
        expect(screen.getAllByText("Solo hay 4 disponibles.")).toHaveLength(1)
        fireEvent.click(fix)
        expect(props.onItemQuantityChange).toHaveBeenCalledWith("b", 4)
    })

    it("una línea sin precio abierto pide el precio en la línea", () => {
        const props = { ...base(), items: [line({ price_mode: "OPEN", unit_price_net: 0, unit_price_gross: 0, total_gross: 0 })] }
        render(<Cart {...props} />)
        fireEvent.click(button("Poner precio"))
        expect(props.onOpenNumpad).toHaveBeenCalledWith("a", "price", 0)
    })

    it("con fabricación se puede configurar el pedido pero no la venta rápida", () => {
        const props = { ...base(), items: [line({ product_type: "MANUFACTURABLE", track_inventory: false })], canQuickSale: { allowed: false, reason: "x" } }
        render(<Cart {...props} />)
        fireEvent.click(button(/Venta rápida/))
        expect(props.onQuickSale).not.toHaveBeenCalled()
        fireEvent.click(button(/Configurar pedido/))
        expect(props.onConfirmSale).toHaveBeenCalled()
        expect(screen.queryByText("x")).toBeNull()
    })

    it("un motivo que no es de una línea se explica en el pie", () => {
        render(<Cart {...base()} canQuickSale={{ allowed: false, reason: "No hay cliente por defecto configurado" }} />)
        expect(screen.getByText("No hay cliente por defecto configurado")).toBeTruthy()
        expect(button(/Venta rápida/)).toHaveProperty("disabled", true)
    })

    it("al quitar una línea el foco pasa a la siguiente, se anuncia y se puede deshacer", async () => {
        const onUndoRemove = vi.fn()
        const Host = () => {
            const [items, setItems] = useState([resma, corchetera])
            const props = base()
            return <Cart {...props} items={items} totals={{ ...props.totals, total_gross: items.reduce((s, i) => s + i.total_gross, 0) }}
                onItemRemove={id => { setItems(items.filter(i => i.cartItemId !== id)) }}
                removedName={items.length < 2 ? "Resma" : undefined} onUndoRemove={onUndoRemove} />
        }
        render(<Host />)
        fireEvent.click(button("Quitar Resma del carrito"))
        await waitFor(() => { expect(document.activeElement).toBe(button("Quitar Corchetera del carrito")) })
        expect(screen.getByRole("status").textContent).toBe("Quitaste Resma. Total $6.000.")
        fireEvent.click(button("Deshacer: devolver Resma"))
        expect(onUndoRemove).toHaveBeenCalled()
    })

    it("en modo táctil la cantidad abre el teclado numérico", () => {
        touch.on = true
        const props = base()
        render(<Cart {...props} />)
        fireEvent.click(button("Cantidad de Resma: 3. Editar"))
        expect(props.onOpenNumpad).toHaveBeenCalledWith("a", "qty", 3)
    })
})

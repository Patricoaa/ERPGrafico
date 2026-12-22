import { describe, it, expect, vi } from "vitest"
import { render, screen, fireEvent } from "@testing-library/react"
import { useEffect } from "react"
import { useForm } from "react-hook-form"
import { Form } from "@/components/ui/form"
import { BOMLineSubstitutesSection } from "../BOMLineSubstitutesSection"

vi.mock("@/components/selectors/ProductSelector", () => ({
    ProductSelector: ({ value }: { value?: string }) => <div data-testid="selector">{value}</div>,
}))

type Values = { lines: { substitutes: { component: string; quantity_factor: number }[] }[] }

const holder: { values: () => Values } = { values: () => ({ lines: [] }) }
const latest = () => holder.values()

function Host({ initial }: { initial: Values }) {
    const form = useForm<Values>({ defaultValues: initial })
    useEffect(() => {
        holder.values = () => form.getValues()
    })
    return (
        <Form {...form}>
            <BOMLineSubstitutesSection
                form={form as never}
                lineIndex={0}
                excludeIds={["1"]}
            />
        </Form>
    )
}

describe("BOMLineSubstitutesSection", () => {
    it("lists the equivalents in order and reorders them", () => {
        render(
            <Host
                initial={{
                    lines: [{ substitutes: [{ component: "10", quantity_factor: 1 }, { component: "11", quantity_factor: 2 }] }],
                }}
            />,
        )
        expect(screen.getAllByTestId("selector").map(n => n.textContent)).toEqual(["10", "11"])
        fireEvent.click(screen.getAllByTitle("Bajar prioridad")[0])
        expect(latest().lines[0].substitutes.map(s => s.component)).toEqual(["11", "10"])
    })

    it("adds an equivalent with factor 1 and removes it", () => {
        render(<Host initial={{ lines: [{ substitutes: [] }] }} />)
        fireEvent.click(screen.getByText("Equivalentes (0)"))
        fireEvent.click(screen.getByText("Agregar equivalente"))
        expect(latest().lines[0].substitutes).toEqual([{ component: "", quantity_factor: 1 }])
        fireEvent.click(screen.getByTitle("Quitar equivalente"))
        expect(latest().lines[0].substitutes).toEqual([])
    })
})

import { describe, expect, it, vi } from "vitest"
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Collection, defineEntity, useEntityCollection } from "@/components/entity-view"
import { HeaderProvider } from "@/components/providers/HeaderProvider"
import { WorkspaceTools } from "../WorkspaceTools"

vi.mock("next/navigation", async (importOriginal) => ({
    ...(await importOriginal<typeof import("next/navigation")>()),
    usePathname: () => "/inventory/products",
}))

interface Item {
    id: number
    name: string
}

const entity = defineEntity<Item>()((f) => ({
    title: "Artículos",
    fields: { name: f.text("name", { label: "Nombre" }) },
}))
const views = entity.views({ table: { columns: ["name"] } })

function Page() {
    const collection = useEntityCollection(entity, { rows: [{ id: 1, name: "Papel" }] })
    return (
        <Collection.Root collection={collection}>
            <Collection.Toolbar />
            <Collection.View table={views.table} />
            <Collection.Analytics>
                <p>Panel de analítica</p>
            </Collection.Analytics>
        </Collection.Root>
    )
}

function Shell({ page }: { page: boolean }) {
    return (
        <HeaderProvider>
            <WorkspaceTools pendingTasksCount={0} onSearchOpen={vi.fn()} onCalculatorOpen={vi.fn()} onInboxOpen={vi.fn()} />
            {page && <Page />}
        </HeaderProvider>
    )
}

describe("analytics button in the tab bar tools (ADR-0158, Enmienda 1)", () => {
    it("lives only in the tools and opens the collection analytics", async () => {
        const user = userEvent.setup()
        render(<Shell page />)
        const tools = screen.getByRole("toolbar", { name: "Herramientas" })
        expect(screen.getAllByRole("button", { name: "Analítica" })).toHaveLength(1)
        await user.click(within(tools).getByRole("button", { name: "Analítica" }))
        expect(within(screen.getByRole("dialog")).getByText("Panel de analítica")).toBeInTheDocument()
    })

    it("disappears when the collection unmounts", () => {
        const { rerender } = render(<Shell page />)
        rerender(<Shell page={false} />)
        expect(screen.queryByRole("button", { name: "Analítica" })).toBeNull()
    })
})

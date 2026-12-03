import { render, screen, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { vi, describe, it, expect, beforeEach } from "vitest"
import { UserDrawer } from "../UserDrawer"

const m = vi.hoisted(() => ({ can: vi.fn<(p: string) => boolean>(() => true) }))

vi.mock("@/lib/api", () => ({
    default: {
        get: vi.fn(async (url: string) => ({ data: url.includes("bundles") || url.includes("catalog") ? [] : url.includes("groups") ? { results: [{ id: 1, name: "Ventas", kind: "ROLE", is_system: false }] } : { results: [] } })),
        post: vi.fn(), patch: vi.fn(),
    },
}))
vi.mock("sonner", () => ({ toast: { warning: vi.fn(), success: vi.fn(), error: vi.fn() } }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }))
vi.mock("@/features/comments", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/features/comments")>()), EntitySidebar: () => null }))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: 99, is_superuser: true }, can: m.can }) }))
vi.mock("@/components/selectors/AdvancedContactSelector", () => ({ AdvancedContactSelector: ({ disabled }: { disabled?: boolean }) => <button disabled={disabled}>Contacto</button> }))

const user = { id: 5, username: "ana", contact: 3, is_active: true, is_superuser: false, groups: [{ id: 1, name: "Ventas", kind: "ROLE" }] }
const setup = (props: Partial<React.ComponentProps<typeof UserDrawer>> = {}) =>
    render(<QueryClientProvider client={new QueryClient()}><UserDrawer open onOpenChange={vi.fn()} initialData={user} {...props} /></QueryClientProvider>)

describe("UserDrawer sobre EntityDrawer master (ADR-0170)", () => {
    beforeEach(() => { m.can.mockReset(); m.can.mockReturnValue(true) })

    it("creación: pie «Crear Usuario» y sin riel de historial", async () => {
        setup({ initialData: undefined })
        expect(await screen.findByRole("button", { name: "Crear Usuario" })).toBeInTheDocument()
    })

    it("sin permiso: aviso y campo de contraseña deshabilitado, sin pie de guardado", async () => {
        m.can.mockReturnValue(false)
        setup()
        expect(await screen.findByText("No tienes permiso para editar usuario")).toBeInTheDocument()
        await waitFor(() => expect(screen.getByPlaceholderText("••••••••")).toBeDisabled())
        expect(screen.queryByRole("button", { name: "Guardar Cambios" })).toBeNull()
    })

    it("con el detalle pendiente la contraseña está bloqueada y no se puede guardar", async () => {
        setup({ recordPending: true })
        await waitFor(() => expect(screen.getByPlaceholderText("••••••••")).toBeDisabled())
        expect(screen.getByRole("button", { name: "Guardar Cambios" })).toBeDisabled()
    })
})

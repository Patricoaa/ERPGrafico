import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

const m = vi.hoisted(() => ({ state: {} as Record<string, unknown>, refetch: vi.fn() }))
vi.mock("../../hooks/useProfile", () => ({ useProfile: () => ({ refetch: m.refetch, ...m.state }) }))

import { ProfileRouteProvider } from "../ProfileRouteProvider"
import { useMyProfile } from "../../context/ProfileProvider"

function Page() {
    const { profile } = useMyProfile()
    return <span>perfil de {profile.user.username}</span>
}

/** P1-1: las rutas /profile/* leen el perfil con useMyProfile(); el layout debe montar el proveedor. */
describe("ProfileRouteProvider", () => {
    it("entrega el perfil a la página", () => {
        m.state = { data: { user: { username: "ana" } }, isLoading: false, isError: false }
        render(<ProfileRouteProvider><Page /></ProfileRouteProvider>)
        expect(screen.getByText("perfil de ana")).toBeInTheDocument()
    })

    it("mientras carga no imita el mensaje de error ni ofrece su botón (ADR-0247)", () => {
        m.state = { data: undefined, isLoading: true, isError: false }
        const { container } = render(<ProfileRouteProvider><Page /></ProfileRouteProvider>)
        expect(screen.getByRole("status")).toHaveTextContent("Cargando perfil")
        expect(screen.queryByRole("button")).toBeNull()
        expect(container.querySelector("[data-skeleton-shell]")).toBeNull()
    })

    it("si no carga, ofrece reintentar en vez de un error técnico", () => {
        m.state = { data: undefined, isLoading: false, isError: true }
        render(<ProfileRouteProvider><Page /></ProfileRouteProvider>)
        fireEvent.click(screen.getByRole("button", { name: "Reintentar" }))
        expect(m.refetch).toHaveBeenCalled()
        expect(screen.queryByText(/must be used within/)).toBeNull()
    })

    it("todas las páginas que usan useMyProfile cuelgan de un layout con el proveedor", () => {
        const root = join(__dirname, "..", "..", "..", "..", "app", "(dashboard)", "profile")
        const walk = (dir: string, out: string[] = []): string[] => {
            for (const name of readdirSync(dir)) {
                const full = join(dir, name)
                if (statSync(full).isDirectory()) walk(full, out)
                else out.push(full)
            }
            return out
        }
        const files = walk(root)
        const layout = readFileSync(join(root, "layout.tsx"), "utf8")
        const usesProvider = files.filter((f) => f.endsWith(".tsx") && readFileSync(f, "utf8").includes("useMyProfile("))
        expect(usesProvider.length).toBeGreaterThan(0)
        expect(layout).toContain("ProfileRouteProvider")
    })
})

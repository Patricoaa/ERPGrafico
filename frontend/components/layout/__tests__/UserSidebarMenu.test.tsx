import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { UserSidebarMenu } from "../UserSidebarMenu"

const mocks = vi.hoisted(() => ({
    changeTheme: vi.fn(),
    logout: vi.fn(),
    onProfileOpen: vi.fn(),
    theme: "system" as string | undefined,
    isSyncing: false,
}))

vi.mock("@/contexts/AuthContext", () => ({
    useAuth: () => ({
        user: {
            username: "pato",
            first_name: "Pato",
            last_name: "Pérez",
            groups: [{ id: 1, name: "Ventas" }],
        },
        logout: mocks.logout,
    }),
}))

vi.mock("next-themes", () => ({
    useTheme: () => ({ theme: mocks.theme }),
}))

vi.mock("@/hooks/useThemeSync", () => ({
    useThemeSync: () => ({ changeTheme: mocks.changeTheme, isSyncing: mocks.isSyncing }),
}))

async function openMenu() {
    const user = userEvent.setup()
    render(<UserSidebarMenu onProfileOpen={mocks.onProfileOpen} />)
    await user.click(screen.getByRole("button", { name: /Pato Pérez/ }))
    return { user, menu: await screen.findByRole("menu") }
}

describe("UserSidebarMenu", () => {
    beforeEach(() => {
        vi.clearAllMocks()
        mocks.theme = "system"
        mocks.isSyncing = false
    })

    it("muestra el atajo de tema bajo Perfil y antes de Cerrar Sesión", async () => {
        const { menu } = await openMenu()

        const profile = within(menu).getByRole("menuitem", { name: "Perfil" })
        const themeGroup = within(menu).getByRole("group", { name: "Tema" })
        const logout = within(menu).getByRole("menuitem", { name: "Cerrar Sesión" })

        expect(profile.compareDocumentPosition(themeGroup) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(themeGroup.compareDocumentPosition(logout) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    it("marca la preferencia de tema actual", async () => {
        mocks.theme = "dark"
        const { menu } = await openMenu()

        expect(within(menu).getByRole("menuitemradio", { name: "Modo oscuro" })).toHaveAttribute("aria-checked", "true")
        expect(within(menu).getByRole("menuitemradio", { name: "Modo claro" })).toHaveAttribute("aria-checked", "false")
        expect(within(menu).getByRole("menuitemradio", { name: "Preferencia del sistema" })).toHaveAttribute("aria-checked", "false")
    })

    it("cambia el tema sin cerrar el menú", async () => {
        const { user, menu } = await openMenu()

        await user.click(within(menu).getByRole("menuitemradio", { name: "Modo oscuro" }))

        expect(mocks.changeTheme).toHaveBeenCalledWith("dark")
        expect(screen.getByRole("menu")).toBeInTheDocument()
        expect(within(menu).getByRole("menuitem", { name: "Perfil" })).toBeInTheDocument()
    })

    it("permite cambiar el tema con teclado", async () => {
        const { user, menu } = await openMenu()
        const dark = within(menu).getByRole("menuitemradio", { name: "Modo oscuro" })

        dark.focus()
        await user.keyboard("{Enter}")

        expect(mocks.changeTheme).toHaveBeenCalledWith("dark")
    })

    it("deshabilita el control mientras sincroniza y no cambia el tema", async () => {
        mocks.isSyncing = true
        const { user, menu } = await openMenu()
        const dark = within(menu).getByRole("menuitemradio", { name: "Modo oscuro" })

        expect(dark).toHaveAttribute("data-disabled")

        await user.click(dark)
        expect(mocks.changeTheme).not.toHaveBeenCalled()
    })
})

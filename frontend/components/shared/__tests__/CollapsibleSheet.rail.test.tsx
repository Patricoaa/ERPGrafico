import { Button } from "@/components/ui/button"
import { describe, it, expect, vi } from "vitest"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Inbox } from "lucide-react"
import { CollapsibleSheet } from "@/components/shared"
import { GlobalModalProvider } from "@/components/providers/GlobalModalProvider"

vi.mock("next/navigation", () => ({ usePathname: () => "/sales", useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }))

function Panel({ fullViewport }: { fullViewport: boolean }) {
    return (
        <GlobalModalProvider>
            <CollapsibleSheet sheetId="t" open onOpenChange={() => {}} tabLabel="Panel" tabIcon={Inbox} side="right" fullViewport={fullViewport} blockingOverlay registerInStack={false}>
                contenido
            </CollapsibleSheet>
        </GlobalModalProvider>
    )
}

describe("CollapsibleSheet bajo la barra de pestañas (sin riel derecho)", () => {
    it("un panel derecho a pantalla completa usa el ancho disponible", async () => {
        render(<Panel fullViewport />)
        const panel = await screen.findByRole("dialog", { name: "Panel" })
        expect(panel.style.right).toBe("calc(var(--tool-rail-width, 0px) + 0px)")
    })

    it("a pantalla completa el ancho nunca supera el viewport", async () => {
        render(
            <GlobalModalProvider>
                <CollapsibleSheet sheetId="w" open onOpenChange={() => {}} tabLabel="Ancho" tabIcon={Inbox} side="right" fullViewport fullWidth={900} blockingOverlay registerInStack={false}>
                    contenido
                </CollapsibleSheet>
            </GlobalModalProvider>
        )
        const panel = await screen.findByRole("dialog", { name: "Ancho" })
        expect(panel.style.maxWidth).toBe("min(900px, calc(100vw - var(--tool-rail-width, 0px)))")
    })

    it("un panel bajo la barra de trabajo no cambia su anclaje", async () => {
        render(<Panel fullViewport={false} />)
        const panel = await screen.findByRole("dialog", { name: "Panel" })
        expect(panel.style.right).toBe("0px")
    })

    describe("clics en las herramientas con un overlay bloqueante abierto", () => {
        function Blocking({ onOpenChange }: { onOpenChange: (open: boolean) => void }) {
            return (
                <GlobalModalProvider>
                    <div data-tool-rail><Button type="button">herramientas</Button></div>
                    <Button type="button">afuera</Button>
                    <CollapsibleSheet sheetId="b" open onOpenChange={onOpenChange} tabLabel="Panel" tabIcon={Inbox} side="right" fullViewport blockingOverlay registerInStack={false}>
                        contenido
                    </CollapsibleSheet>
                </GlobalModalProvider>
            )
        }

        it("no cierran el panel: la herramienta decide (alternar o cambiar de panel)", async () => {
            const onOpenChange = vi.fn()
            render(<Blocking onOpenChange={onOpenChange} />)
            await screen.findByRole("dialog", { name: "Panel" })
            // body queda con pointer-events:none bajo un modal de Radix; las herramientas lo reactivan
            const user = userEvent.setup({ pointerEventsCheck: 0 })
            await user.click(screen.getByText("herramientas"))
            expect(onOpenChange).not.toHaveBeenCalledWith(false)
        })

        it("un clic fuera de las herramientas y del panel sí lo cierra", async () => {
            const onOpenChange = vi.fn()
            render(<Blocking onOpenChange={onOpenChange} />)
            await screen.findByRole("dialog", { name: "Panel" })
            const user = userEvent.setup({ pointerEventsCheck: 0 })
            await user.click(screen.getByText("afuera"))
            expect(onOpenChange).toHaveBeenCalledWith(false)
        })
    })
})

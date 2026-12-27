import { useState } from "react"
import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, userEvent, waitFor, within } from "storybook/test"
import { Button } from "@/components/ui/button"
import { BaseModal } from "./BaseModal"
import { Drawer, type DrawerProps } from "./Drawer"

/** Un modal del que se abre un drawer (p. ej. «Nuevo contacto» en el asistente de compra). */
function DrawerOverModal(props: Partial<DrawerProps>) {
    const [open, setOpen] = useState(false)
    return (
        <div id="main-content" className="relative h-dvh overflow-hidden">
            <div>Página</div>
            <BaseModal open onOpenChange={() => {}} asDialog variant="wizard" size="full" title="Compra">
                <Button onClick={() => setOpen(true)}>Crear</Button>
                <Drawer open={open} onOpenChange={setOpen} side="left" defaultSize="50%" title="Nuevo registro" {...props}>
                    <input aria-label="Nombre" />
                </Drawer>
            </BaseModal>
        </div>
    )
}

const meta = {
    title: "Shared/Drawer",
    component: DrawerOverModal,
    parameters: { layout: "fullscreen" },
} satisfies Meta<typeof DrawerOverModal>

export default meta
type Story = StoryObj<typeof meta>

/** El drawer es lo que está en el punto donde se dibuja su campo: nada lo tapa. */
const expectDrawerOnTop: Story["play"] = async () => {
    const body = within(document.body)
    await userEvent.click(await body.findByRole("button", { name: "Crear" }))
    const field = await body.findByLabelText("Nombre")
    await waitFor(() => {
        const box = field.getBoundingClientRect()
        const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
        expect(top).toBe(field)
    }, { timeout: 3000 })
    await userEvent.type(field, "Ana")
    await expect(field).toHaveValue("Ana")
}

/** Sin `boundary`: dentro de un modal el drawer se ancla a la pantalla. */
export const SobreModal: Story = { play: expectDrawerOnTop }

export const SobreModalConVelo: Story = {
    args: { boundary: "screen", showOverlay: true },
    play: expectDrawerOnTop,
}

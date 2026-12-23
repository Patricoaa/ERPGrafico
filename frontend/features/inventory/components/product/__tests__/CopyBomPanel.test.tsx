import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { Product } from "@/types/entities"

const { copyBom } = vi.hoisted(() => ({ copyBom: vi.fn() }))
vi.mock("../../../hooks/useCopyBom", () => ({ useCopyBom: () => ({ copyBom, isCopying: false }) }))

import { CopyBomPanel } from "../CopyBomPanel"

const product = (id: number, has_active_bom: boolean) => ({ id, name: `P${id}`, has_active_bom }) as Product
const template = product(1, true)
const withBom = product(2, true)
const without = product(3, false)

const show = (targets: Product[], tpl = template) =>
    render(<CopyBomPanel template={tpl} variants={[withBom, without]} targets={targets} onCopied={vi.fn()} />)

describe("CopyBomPanel (#851)", () => {
    beforeEach(() => copyBom.mockReset())

    it("no reemplaza una LdM salvo que se pida", async () => {
        show([withBom, without])
        await userEvent.click(screen.getByRole("button", { name: "Copiar a 1 variante" }))
        expect(copyBom.mock.calls[0][0]).toEqual({ variant_ids: [2, 3], source_variant: null, replace: false })

        await userEvent.click(screen.getByRole("switch"))
        await userEvent.click(screen.getByRole("button", { name: "Copiar a 2 variantes" }))
        expect(copyBom.mock.calls[1][0]).toMatchObject({ replace: true })
    })

    it("sin LdM en la plantilla copia desde una variante, que no es destino de sí misma", async () => {
        show([withBom, without], product(1, false))
        await userEvent.click(screen.getByRole("button", { name: "Copiar a 1 variante" }))
        expect(copyBom.mock.calls[0][0]).toEqual({ variant_ids: [3], source_variant: 2, replace: false })
    })

    it("sin ninguna LdM lo explica", () => {
        render(<CopyBomPanel template={product(1, false)} variants={[without]} targets={[without]} onCopied={vi.fn()} />)
        expect(screen.queryByRole("button")).not.toBeInTheDocument()
    })
})

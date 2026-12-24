import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { VariantBomRow } from "../../../entity-view/variantBom.entity"

const { copyBom } = vi.hoisted(() => ({ copyBom: vi.fn() }))
vi.mock("../../../hooks/useCopyBom", () => ({ useCopyBom: () => ({ copyBom, isCopying: false }) }))

import { CopyBomPanel } from "../CopyBomPanel"

const template = { id: 1, name: "P1" }
const withBom: VariantBomRow = { id: 2, name: "P2", required: false, bom: { id: 9, product: 2, name: "LdM", active: true, yield_quantity: 1, lines: [] } }
const without: VariantBomRow = { id: 3, name: "P3", required: false }

const show = (targets: VariantBomRow[], templateHasBom = true) =>
    render(<CopyBomPanel template={template} templateHasBom={templateHasBom} variants={[withBom, without]} targets={targets} onCopied={vi.fn()} />)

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
        show([withBom, without], false)
        await userEvent.click(screen.getByRole("button", { name: "Copiar a 1 variante" }))
        expect(copyBom.mock.calls[0][0]).toEqual({ variant_ids: [3], source_variant: 2, replace: false })
    })

    it("sin ninguna LdM lo explica", () => {
        render(<CopyBomPanel template={template} templateHasBom={false} variants={[without]} targets={[without]} onCopied={vi.fn()} />)
        expect(screen.queryByRole("button")).not.toBeInTheDocument()
    })
})

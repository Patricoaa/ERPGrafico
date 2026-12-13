import { describe, expect, it, vi } from "vitest"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

const ACCOUNT = { id: 1, code: "1.1.01", name: "Documentos y cuentas por cobrar a clientes nacionales", account_type: "ASSET" }
vi.mock("@/hooks/useAccountSearch", () => ({
    useAccountSearch: () => ({ accounts: [ACCOUNT], loading: false }),
    useSingleAccount: () => ({ account: ACCOUNT }),
}))

import { AccountSelector } from "../AccountSelector"

const trigger = () => screen.getByRole("combobox", { name: "CxC Clientes" })

describe("AccountSelector inline", () => {
    it("muestra el nombre completo al pasar el cursor", () => {
        render(<AccountSelector variant="inline" ariaLabel="CxC Clientes" value="1" onChange={vi.fn()} />)
        expect(screen.getByTitle(ACCOUNT.name)).toBeInTheDocument()
    })

    it("con error queda marcado como inválido y vinculado al mensaje", () => {
        render(<><AccountSelector variant="inline" ariaLabel="CxC Clientes" value="1" onChange={vi.fn()} error="Obligatoria" ariaDescribedBy="msg" /><p id="msg">Obligatoria</p></>)
        expect(trigger()).toHaveAttribute("aria-invalid", "true")
        expect(trigger()).toHaveAccessibleDescription("Obligatoria")
    })

    it("sin error no se marca", () => {
        render(<AccountSelector variant="inline" ariaLabel="CxC Clientes" value="1" onChange={vi.fn()} />)
        expect(trigger()).not.toHaveAttribute("aria-invalid")
    })
})

describe("AccountSelector codePrefix", () => {
    it("ofrece solo las cuentas de la rama pedida", async () => {
        render(<AccountSelector label="Cuenta" codePrefix="2.1" onChange={vi.fn()} />)
        await userEvent.click(screen.getByRole("combobox"))
        expect(screen.queryByText(ACCOUNT.name)).not.toBeInTheDocument()
    })
})

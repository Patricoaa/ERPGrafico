import { describe, expect, it } from "vitest"
import { workbenchItemEntity } from "../../entity-view/reconciliationWorkbench.entity"
import { counterpartName, isDeposit, operationLabel } from "../systemItem"

const ACCOUNT = 9
const accounts = { from_account_name: "Caja", to_account_name: "Banco" }

describe("movimiento de tesorería en la mesa de conciliación", () => {
    it.each([
        ["INBOUND", 9, "Depósito", "Editorial Andes"],
        ["OUTBOUND", undefined, "Retiro", "Editorial Andes"],
        ["TRANSFER", 9, "Traspaso entrante", "Caja"],
        ["TRANSFER", 4, "Traspaso saliente", "Banco"],
        ["ADJUSTMENT", 9, "Ajuste", "Redondeo"],
    ] as const)("%s hacia la cuenta %s: «%s», %s", (movement_type, to_account, label, name) => {
        const item = { movement_type, to_account, ...accounts, partner_name: "Editorial Andes", justify_reason_display: "Redondeo" }
        expect(operationLabel(item, ACCOUNT)).toBe(label)
        expect(counterpartName(item, ACCOUNT)).toBe(name)
    })

    it("un traspaso solo es depósito si llega a la cuenta conciliada", () => {
        expect(isDeposit({ movement_type: "TRANSFER", to_account: 9 }, ACCOUNT)).toBe(true)
        expect(isDeposit({ movement_type: "TRANSFER", to_account: 4 }, ACCOUNT)).toBe(false)
    })

    it("la fila se titula con la operación y no lleva avatar", () => {
        const { movement } = workbenchItemEntity.fields
        expect(movement.label).toBe("Movimiento")
        expect(movement.options).not.toHaveProperty("leading")
    })
})

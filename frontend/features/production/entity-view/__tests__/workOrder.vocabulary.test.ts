import { describe, expect, it } from "vitest"
import { jobTitle, workOrderEntity } from "../workOrder.entity"
import { resolveStatus } from "@/lib/badge-resolvers"

/** P1-9: una OT tiene un título y un vocabulario, sea cual sea la vista. */
describe("OT · título y vocabulario", () => {
    it("sin descripción, el título cae al producto (no «—»)", () => {
        expect(jobTitle({ product_description: undefined, description: "", product_name: "Tarjetas 9x5" })).toBe("Tarjetas 9x5")
    })

    it("quita el sufijo de la OV y prefiere la descripción del trabajo", () => {
        expect(jobTitle({ product_description: "Volantes - OV-12", description: "otro", product_name: "Papel" })).toBe("Volantes")
    })

    it("el estado terminado se llama «Finalizada» en el filtro", () => {
        const filter = workOrderEntity.query?.filters?.status
        const raw = filter && "options" in filter ? filter.options : []
        const options: readonly { value: string; label: string }[] = raw === "remote" ? [] : raw
        expect(options.find((o) => o.value === "FINISHED")?.label).toBe("Finalizada")
    })

    it("la insignia de estado dice «Finalizada»", () => {
        expect(resolveStatus("FINISHED").label).toBe("Finalizada")
    })
})

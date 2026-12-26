import { describe, expect, it, vi } from "vitest"
import api from "@/lib/api"
import { fetchEntityConfig } from "@/lib/api/entity-prefixes"
import { formatEntityDisplay, renderEntitySubtitle } from "../entity-registry"

describe("formatEntityDisplay", () => {
    it("returns '' for a null record (selector rendered before any value exists)", () => {
        expect(formatEntityDisplay("production.workorder", null)).toBe("")
    })

    it("returns '' for undefined", () => {
        expect(formatEntityDisplay("production.workorder", undefined)).toBe("")
    })

    it("returns '' for non-object data", () => {
        // @ts-expect-error — runtime guard for callers that pass a primitive by mistake
        expect(formatEntityDisplay("production.workorder", "OT-1")).toBe("")
    })

    it("prefers the backend-supplied display_id", () => {
        expect(
            formatEntityDisplay("sales.saleorder", { id: 7, number: "000007", display_id: "OV-7" }),
        ).toBe("OV-7")
    })

    it("falls back to the registry shortTemplate", () => {
        expect(formatEntityDisplay("production.workorder", { id: 12, number: "12" })).toBe("OT-12")
    })

    it("falls back to data.id when the entity has no template", () => {
        expect(formatEntityDisplay("unknown.entity", { id: 42 })).toBe("42")
    })
})

describe("renderEntitySubtitle con plantillas del backend", () => {
    it("lee `{get_x_display}` del campo `x_display` que entrega el serializador", async () => {
        vi.spyOn(api, "get").mockResolvedValue({ data: [{ label: "hr.absence", title: "Inasistencia", prefix: "", shortTemplate: "", displayTemplate: "", subtitleTemplate: "{get_absence_type_display}", icon: "", listUrl: "" }] })
        await fetchEntityConfig()
        expect(renderEntitySubtitle("hr.absence", { absence_type: "LICENCIA", absence_type_display: "Licencia médica" })).toBe("Licencia médica")
    })
})

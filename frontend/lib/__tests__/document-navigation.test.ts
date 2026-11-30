import { describe, it, expect, vi } from "vitest"
import { documentHomeUrl, documentHref, formatOpenParam, parseOpenParam } from "../document-navigation"

vi.mock("@/lib/entity-drawers", () => ({
    hasEntityDrawer: (label: string) => ["sales.saledelivery", "treasury.check", "accounting.budget"].includes(label),
}))

/** ADR-0168: formato del único enlace profundo `?open=label:id`. */
describe("document navigation", () => {
    it("parses a valid open value and keeps the requested view", () => {
        expect(parseOpenParam("sales.saledelivery:9")).toEqual({ label: "sales.saledelivery", id: 9 })
        expect(parseOpenParam("accounting.budget:4", "execution")).toEqual({ label: "accounting.budget", id: 4, view: "execution" })
    })

    it.each(["", "sales.saledelivery", "sales.saledelivery:", "sales.saledelivery:0", "sales.saledelivery:-3", "saledelivery:9", "sales.saledelivery:9x", "../x.y:1"])(
        "rejects a malformed open value %j",
        (raw) => expect(parseOpenParam(raw)).toBeNull(),
    )

    it("rejects a missing value", () => {
        expect(parseOpenParam(null)).toBeNull()
        expect(parseOpenParam(undefined)).toBeNull()
    })

    it("formats and parses symmetrically", () => {
        expect(parseOpenParam(formatOpenParam("treasury.check", 12))).toEqual({ label: "treasury.check", id: 12 })
    })

    it("uses the registry listUrl as the background page", () => {
        expect(documentHomeUrl("sales.saledelivery")).toBe("/sales/dtes/fulfillment")
        expect(documentHomeUrl("treasury.check")).toBe("/treasury/operaciones/checks")
        expect(documentHomeUrl("unknown.thing")).toBe("/")
    })

    it("links to the background page with ?open (and &view when asked)", () => {
        expect(documentHref({ label: "sales.saledelivery", id: 9 })).toBe("/sales/dtes/fulfillment?open=sales.saledelivery:9")
        expect(documentHref({ label: "accounting.budget", id: 4, view: "execution" }))
            .toBe("/finances/budgets/list?open=accounting.budget:4&view=execution")
    })

    it("links a type without a registered sheet to its background page only", () => {
        expect(documentHref({ label: "core.backgroundjob", id: 3 })).toBe("/security/jobs")
    })
})

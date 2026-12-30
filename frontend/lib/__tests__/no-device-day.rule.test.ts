import { Linter } from "eslint"
import { describe, expect, it } from "vitest"
import plugin from "../../eslint-rules/date-handling.mjs"

const linter = new Linter()
const count = (code: string, filename = "features/x/a.ts") =>
    linter.verify(code, [{ files: ["**/*.ts"], plugins: { dates: plugin as never }, rules: { "dates/no-device-day": "error" } }], { filename }).length

describe("dates/no-device-day", () => {
    it.each([
        'd.toISOString().split("T")[0]',
        "d.toISOString().slice(0, 10)",
        'value.split("T")[0]',
        "new Date().getFullYear()",
        "toDateOnlyISO(new Date())",
        'format(new Date(), "yyyy")',
        "startOfYear(new Date())",
        "serverDate ?? new Date()",
    ])("rechaza %s", (code) => expect(count(code)).toBe(1))

    it.each([
        "toDateOnlyISO(d)",
        "businessDayOf(row.created_at)",
        "new Date().getTime()",
        "new Date(2026, 0, 1).getFullYear()",
        "now.toISOString()",
        "items.slice(0, 10)",
        'text.split(",")',
    ])("acepta %s", (code) => expect(count(code)).toBe(0))

    it("no revisa el módulo que implementa la regla", () => {
        expect(count("new Date().getFullYear()", "lib/business-date.ts")).toBe(0)
    })
})

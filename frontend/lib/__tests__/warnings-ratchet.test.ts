import { describe, it, expect } from "vitest"
import { bucketOf, census, compare, total } from "../../eslint-rules/warnings-ratchet.mjs"

const file = (filePath: string, ...messages: Array<[number, string | null]>) => ({
    filePath,
    messages: messages.map(([severity, ruleId]) => ({ severity, ruleId })),
})

describe("warnings ratchet", () => {
    it("buckets by feature/component folder, otherwise by first segment", () => {
        expect(bucketOf("features/pos/hooks/useCart.ts")).toBe("features/pos")
        expect(bucketOf("components/shared/StatusBadge.tsx")).toBe("components/shared")
        expect(bucketOf("lib/server-fetch.ts")).toBe("lib")
        expect(bucketOf("middleware.ts")).toBe("(root)")
    })

    it("counts warnings per folder and rule, and errors apart", () => {
        const { errors, cells } = census(
            [
                file("/r/features/pos/a.ts", [1, "x"], [1, "x"], [2, "y"]),
                file("/r/lib/b.ts", [1, null]),
            ],
            "/r",
        )
        expect(errors).toBe(1)
        expect(cells).toEqual({ "features/pos": { x: 2 }, lib: { "(no-rule)": 1 } })
        expect(total(cells)).toBe(3)
    })

    it("passes when the census equals the baseline", () => {
        expect(compare({ a: { r: 2 } }, { a: { r: 2 } })).toEqual([])
    })

    it("fails on a grown cell and on a brand new cell", () => {
        expect(compare({ a: { r: 2 } }, { a: { r: 3 } })).toHaveLength(1)
        expect(compare({ a: { r: 2 } }, { a: { r: 2 }, b: { s: 1 } })).toHaveLength(1)
    })

    it("fails on an improvement until the baseline is updated", () => {
        const [problem] = compare({ a: { r: 2 } }, { a: { r: 1 } })
        expect(problem).toContain("--update")
        expect(compare({ a: { r: 2 } }, {})).toHaveLength(1)
    })
})

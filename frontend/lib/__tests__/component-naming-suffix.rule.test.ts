import { describe, it, expect } from "vitest"
import { Linter } from "eslint"
import tsParser from "@typescript-eslint/parser"
import rule from "../../eslint-rules/component-naming-suffix.mjs"

function lint(code: string, filename = "features/x/components/Thing.tsx") {
    const linter = new Linter()
    return linter.verify(
        code,
        [
            {
                files: ["**/*.tsx"],
                languageOptions: { parser: tsParser, parserOptions: { ecmaFeatures: { jsx: true } } },
                plugins: { naming: { rules: { "component-suffix": rule } } },
                rules: { "naming/component-suffix": "warn" },
            },
        ],
        filename,
    )
}

describe("naming/component-suffix", () => {
    it("flags an exported PascalCase component without a surface suffix", () => {
        const [msg] = lint("export function PartnerThing() { return null }")
        expect(msg?.message).toContain("PartnerThing")
    })

    it("rejects the FormModal and FormDrawer suffixes (G11), also under forms/", () => {
        for (const name of ["PartnerFormModal", "PartnerFormDrawer"]) {
            for (const dir of ["components", "components/forms"]) {
                expect(lint(`export function ${name}() { return null }`, `features/x/${dir}/${name}.tsx`)).toHaveLength(1)
            }
        }
        expect(lint("export function usePartnerFormDrawer() { return null }")).toEqual([])
    })

    it("rejects the banned suffixes however the component is exported", () => {
        for (const code of [
            "function AFormDrawer() { return null }\nexport { AFormDrawer }",
            "function B() { return null }\nexport { B as AFormDrawer }",
            "function AFormDrawer() { return null }\nexport default AFormDrawer",
            "function AFormDrawer() { return null }\nexport default memo(AFormDrawer)",
            'export { AFormDrawer } from "./x"',
            "export const a = 1, AFormDrawer = () => null",
        ]) {
            expect(lint(code), code).toHaveLength(1)
        }
    })

    it("rejects them outside features/*/components too", () => {
        for (const file of ["features/a/b/components/XFormModal.tsx", "components/selectors/XFormModal.tsx", "app/x/XFormModal.tsx"]) {
            expect(lint("export function XFormModal() { return null }", file), file).toHaveLength(1)
        }
        expect(lint("export function PartnerThing() { return null }", "components/selectors/Thing.tsx")).toEqual([])
    })

    it("accepts an allowed suffix", () => {
        expect(lint("export function PartnerStep() { return null }")).toEqual([])
    })

    it("accepts the surface-less semantic suffixes (ADR-0182)", () => {
        for (const name of ["PartnerChoice", "AmountCell", "AccountRow", "CheckoutDocumentsList", "FiscalMatchSearchToolbar", "PlanningEmptyState", "DateBadge", "DocumentRefLink", "EmployeeMovementsHistory", "POSIdleScreen", "POSStepper"]) {
            expect(lint(`export function ${name}() { return null }`)).toEqual([])
        }
    })

    it("ignores lowerCamelCase exports: they are helpers, not components", () => {
        expect(lint("export function formatDuration() { return '' }")).toEqual([])
        expect(lint("export function touchRow() { return '' }")).toEqual([])
    })

    it("does not look at files outside components/", () => {
        expect(lint("export function PartnerThing() { return null }", "features/x/lib/Thing.tsx")).toEqual([])
    })
})

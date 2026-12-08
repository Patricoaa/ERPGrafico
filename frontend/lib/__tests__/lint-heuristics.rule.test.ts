import { describe, it, expect } from "vitest"
import { Linter, type ESLint } from "eslint"
import tsParser from "@typescript-eslint/parser"
import markLocal from "../../eslint-rules/mutation-must-mark-local.mjs"
import statusBadge from "../../eslint-rules/status-must-use-statusbadge.mjs"
import formsHook from "../../eslint-rules/forms-must-use-hook.mjs"
import noApi from "../../eslint-rules/fsd-no-api-in-component.mjs"

function count(rule: unknown, code: string) {
    const plugins = { local: { rules: { rule } } } as unknown as Record<string, ESLint.Plugin>
    return new Linter().verify(
        code,
        [{
            files: ["**/*.tsx"],
            languageOptions: { parser: tsParser, parserOptions: { ecmaFeatures: { jsx: true } } },
            plugins,
            rules: { "local/rule": "warn" },
        }],
        "features/x/hooks/Thing.tsx",
    ).length
}

describe("mutation/must-mark-local", () => {
    const helper = "const invalidate = () => { markLocalMutation(); refresh() }\n"

    it("accepts a helper of the same file that marks", () => {
        expect(count(markLocal, `${helper}useMutation({ onSuccess: invalidate })`)).toBe(0)
        expect(count(markLocal, `${helper}useMutation({ onSuccess: () => { done(); invalidate() } })`)).toBe(0)
        expect(count(markLocal, "useMutation({ onSuccess: () => { invalidate() } })\nfunction invalidate() { markLocalMutation() }")).toBe(0)
    })

    it("still flags an onSuccess that never marks", () => {
        expect(count(markLocal, "const refresh = () => { reload() }\nuseMutation({ onSuccess: () => { refresh() } })")).toBe(1)
    })
})

describe("status/must-use-statusbadge", () => {
    it("accepts handing the status to an authorized renderer", () => {
        expect(count(statusBadge, "const a = <AutoSaveStatusBadge status={ctx.status} />")).toBe(0)
        expect(count(statusBadge, "const a = <DataCell.Status status={v.status} />")).toBe(0)
    })

    it("still flags a raw status", () => {
        expect(count(statusBadge, "const a = <span>{order.status}</span>")).toBe(1)
        expect(count(statusBadge, "const a = <Chip title={order.status} />")).toBe(1)
    })
})

describe("forms/must-use-hook", () => {
    it("accepts a self-closing submit target", () => {
        expect(count(formsHook, "const a = <form id={formId} onSubmit={save} />")).toBe(0)
    })

    it("still flags a form with fields and no useForm", () => {
        expect(count(formsHook, "const a = <form><input /></form>")).toBe(1)
    })
})

describe("data-layer/no-api-outside (G31)", () => {
    function lintAt(filename: string, code = 'import api from "@/lib/api"') {
        const plugins = { local: { rules: { rule: noApi } } } as unknown as Record<string, ESLint.Plugin>
        return new Linter().verify(
            code,
            [{ files: ["**/*.{ts,tsx}"], languageOptions: { parser: tsParser }, plugins, rules: { "local/rule": "error" } }],
            filename,
        ).length
    }

    it("flags the client outside the data layer", () => {
        for (const file of ["features/x/components/A.tsx", "app/(dashboard)/x/page.tsx", "contexts/C.tsx", "components/shared/B.tsx"]) {
            expect(lintAt(file), file).toBe(1)
        }
    })

    it("allows the data layer", () => {
        for (const file of ["features/treasury/checks/api.ts", "features/x/api/xApi.ts", "features/x/hooks/useX.ts", "hooks/useY.ts", "lib/bounded-list.ts"]) {
            expect(lintAt(file), file).toBe(0)
        }
    })

    it("allows importing only the auth event names", () => {
        expect(lintAt("contexts/AuthContext.tsx", 'import { AUTH_UNAUTHORIZED_EVENT, AUTH_FORBIDDEN_EVENT } from "@/lib/api"')).toBe(0)
    })

    it("flags the client imported by name, next to an allowed one or re-exported", () => {
        for (const code of [
            'import api, { AUTH_FORBIDDEN_EVENT } from "@/lib/api"',
            'import { pollTask } from "@/lib/api"',
            'export { default as api } from "@/lib/api"',
            'export * from "@/lib/api"',
        ]) {
            expect(lintAt("contexts/C.tsx", code), code).toBe(1)
        }
    })

    it("flags the lazy, relative and default-import ways of reaching the client", () => {
        for (const code of [
            'import("@/lib/api").then((m) => m.default)',
            'import api from "../lib/api"',
            'import api from "@/lib/api/index"',
            'import AUTH_X_EVENT from "@/lib/api"',
            'import * as AUTH_X_EVENT from "@/lib/api"',
        ]) {
            expect(lintAt("contexts/C.tsx", code), code).toBe(1)
        }
        expect(lintAt("contexts/C.tsx", 'import { x } from "@/lib/api/entity-prefixes"')).toBe(0)
        expect(lintAt("contexts/C.tsx", 'import("@/lib/utils")')).toBe(0)
    })
})

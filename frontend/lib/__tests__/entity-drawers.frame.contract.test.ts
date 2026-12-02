import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it, vi } from "vitest"

vi.mock("next/dynamic", () => ({ default: () => () => null }))
import { ENTITY_DRAWERS } from "../entity-drawers"
import { CLASSIFICATION } from "./support/drawerClassification"

/**
 * ADR-0170 phase 8: every `ENTITY_DRAWERS` entry is classified. `entity` renders `EntityDrawer`,
 * `document` renders a document sheet (`DocumentSheet` / `DocumentDrawerShell`), and `exception`
 * is a documented reason it does not (wizards, operation forms, legacy, pending migration).
 * A new registry entry fails this test until it is classified, so the frame cannot erode silently.
 */

// The file must RENDER a frame element (not merely mention one in a comment or import), so a drawer
// cannot satisfy the contract while still mounting its own `<Drawer>`.
const FRAME_JSX = /<(EntityDrawer|DocumentDrawerShell|DocumentSheet|OrderSheet|InvoiceSheet|PaymentSheet|BankStatementSheet|POSSessionSheet|AccountingPeriodSheet|F29DeclarationSheet)[\s>/]/
const HAND_MADE_DRAWER = /<Drawer[\s>]/

describe("ENTITY_DRAWERS — marco único (ADR-0170 fase 8)", () => {
    it("clasifica exactamente las entradas del registro", () => {
        expect(Object.keys(CLASSIFICATION).sort()).toEqual(Object.keys(ENTITY_DRAWERS).sort())
    })

    it.each(Object.entries(CLASSIFICATION).filter(([, e]) => e.kind !== "exception"))("%s renderiza el marco", (_label, entry) => {
        if (entry.kind === "exception") return
        const source = readFileSync(join(process.cwd(), entry.file), "utf8")
        expect(source).toMatch(FRAME_JSX)
    })

    it.each(Object.entries(CLASSIFICATION).filter(([, e]) => e.kind !== "exception"))("%s no monta un <Drawer> a mano", (_label, entry) => {
        if (entry.kind === "exception") return
        const source = readFileSync(join(process.cwd(), entry.file), "utf8")
        // A skeleton `<Drawer>` while an id-resolver loads is the only tolerated use; it never owns the form.
        const mounts = source.match(new RegExp(HAND_MADE_DRAWER, "g")) ?? []
        expect(mounts.length).toBeLessThanOrEqual(source.includes("isLoading") || source.includes("skeleton") ? 1 : 0)
    })
})

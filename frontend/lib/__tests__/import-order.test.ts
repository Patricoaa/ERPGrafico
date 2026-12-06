// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * Evaluation order inside an import cycle depends on which module is imported first (#496).
 * Each case imports, with an empty module registry, a module that used to reach a reader of its
 * own exports before they existed.
 */
describe("modules can be the first import of the graph", () => {
    beforeEach(() => vi.resetModules())

    it("treasuryMovement.entity", async () => {
        const mod = await import("@/features/treasury/entity-view/treasuryMovement.entity")
        expect(mod.treasuryMovementEntity).toBeDefined()
    }, 120_000)

    it("employeeMovement.entity", async () => {
        const mod = await import("@/features/hr/entity-view/employeeMovement.entity")
        expect(mod.employeeMovementViews).toBeDefined()
    }, 120_000)
})

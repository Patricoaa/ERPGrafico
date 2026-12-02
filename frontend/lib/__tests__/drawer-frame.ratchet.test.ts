import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"
import { describe, expect, it } from "vitest"

/**
 * ADR-0170 ratchet: a hand-mounted `<Drawer>` is allowed only where the frame cannot own the surface.
 * Any new file that mounts `<Drawer>` fails here until it is justified below (or, better, uses
 * `EntityDrawer` / `DocumentDrawerShell`). Shrink this list; never grow it without a reason.
 */
const ALLOWED: Record<string, string> = {
    // Infrastructure: the primitives the frame is built from.
    "components/shared/BaseModal.tsx": "modal primitive",
    "components/shared/DrawerFrame.tsx": "the frame itself",
    "components/shared/GenericWizard.tsx": "wizard primitive (ADR-0143)",
    "features/_shared/drawer/DrawerFormFooter.tsx": "footer helper",
    // Wizards and embedded work surfaces (out of scope, ADR-0143 / spec §2).
    "features/notes/components/UnifiedNoteWizard.tsx": "wizard",
    "features/production/components/WorkOrderWizard.tsx": "wizard",
    "features/production/components/MobileStageDrawer.tsx": "stage navigator of the work-order wizard",
    "features/purchasing/components/PurchaseCheckoutWizard.tsx": "wizard",
    "features/sales/components/forms/AdvancedManufacturingDrawer.tsx": "sub-form of the sales checkout wizard",
    "features/finance/bank-reconciliation/components/ReconciliationPanel.tsx": "reconciliation workbench panel",
    "features/finance/bank-reconciliation/components/ReconciliationWorkbenchTab.tsx": "reconciliation workbench shell",
    // Small auxiliary drawers that are not entity records.
    "features/documents/components/DocumentRelationsButton.tsx": "relations list opened from a document",
    "features/users/hooks/useGroupRecordActions.tsx": "group composition viewer opened from the row menu",
    "features/inventory/components/ProductDrawerById.tsx": "skeleton while the product detail loads",
    // Pending migration (known gap).
    "features/accounting/components/JournalEntryDrawer.tsx": "PENDING: journal-entry form with its own view/edit/create modes",
}

const ROOT = process.cwd()
const MOUNT = /<Drawer($|[\s>])/m

function walk(dir: string, out: string[] = []): string[] {
    for (const name of readdirSync(dir)) {
        const full = join(dir, name)
        if (statSync(full).isDirectory()) {
            if (name === "node_modules" || name === ".next" || name === "__tests__") continue
            walk(full, out)
        } else if (name.endsWith(".tsx") && !/\.(test|stories)\.tsx$/.test(name)) {
            out.push(full)
        }
    }
    return out
}

describe("drawer frame ratchet (ADR-0170)", () => {
    const mounting = ["features", "components", "app"]
        .flatMap((dir) => walk(join(ROOT, dir)))
        .filter((file) => MOUNT.test(readFileSync(file, "utf8")))
        .map((file) => relative(ROOT, file))
        .sort()

    it("no file mounts a hand-made <Drawer> outside the allowlist", () => {
        expect(mounting.filter((file) => !(file in ALLOWED))).toEqual([])
    })

    it("the allowlist has no stale entries", () => {
        expect(Object.keys(ALLOWED).filter((file) => !mounting.includes(file)).sort()).toEqual([])
    })
})

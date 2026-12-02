import { describe, expect, it } from "vitest"
import { getEntityMetadata } from "../entity-registry"

/**
 * ADR-0170 §4.5: every drawer migrated to the `catalog` archetype resolves its edit permission from
 * ENTITY_REGISTRY. A label without `changePermission` falls back to `{app}.change_{model}` derived from
 * the label, which is wrong whenever the label and the Django model differ (e.g. `inventory.category`
 * → `ProductCategory`), and the drawer would open read-only for everyone.
 */
const CATALOG_LABELS = [
    "inventory.warehouse",
    "inventory.uom",
    "inventory.uomcategory",
    "inventory.category",
    "inventory.attribute",
    "settings.group",
    "hr.payrollconcept",
    "hr.absence",
    "hr.employeemovement",
    "treasury.terminaldevice",
    "treasury.terminalprovider",
    "treasury.creditline",
    "treasury.bank",
    "treasury.paymentmethod",
] as const

describe("EntityDrawer catalog — permisos (ADR-0170)", () => {
    it.each(CATALOG_LABELS)("cada label catalog de §4.5 declara changePermission en ENTITY_REGISTRY: %s", (label) => {
        expect(getEntityMetadata(label)?.changePermission).toMatch(/^[a-z_]+\.change_[a-z_]+$/)
    })
})

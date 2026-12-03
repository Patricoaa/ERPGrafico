import { formDrawerWidth, type FormComplexity } from "@/lib/form-widths"
import type { EntityDrawerArchetype } from "./resolveEntityDrawerMode"

export interface EntityDrawerPreset {
    side: "left" | "bottom"
    /** Drawer size for the archetype; `size` only applies to catalog / record. */
    size: (size: FormComplexity | undefined, hasRecord: boolean) => string
    /** Comments + activity rail when the record exists. */
    rail: boolean
    /** Save/cancel footer when the drawer passes `form`. */
    footer: boolean
}

/** What each archetype fixes (component-entity-drawer.md §2, ADR-0170). */
export const ENTITY_DRAWER_PRESETS: Record<EntityDrawerArchetype, EntityDrawerPreset> = {
    catalog: { side: "left", size: (size, hasRecord) => formDrawerWidth(size ?? "simple", hasRecord), rail: true, footer: true },
    master: { side: "left", size: (_size, hasRecord) => formDrawerWidth("master", hasRecord), rail: true, footer: true },
    record: { side: "left", size: (size, hasRecord) => formDrawerWidth(size ?? "complex", hasRecord), rail: true, footer: false },
    ledger: { side: "bottom", size: () => "75vh", rail: false, footer: false },
}

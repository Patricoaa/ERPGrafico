import { createContext, type ReactNode } from "react"

export interface EntityDrawerContext {
    mode: "create" | "edit" | "view"
    readOnly: boolean
    editableFields: string[]
    isFieldEditable: (name: string) => boolean
}

/** What EntityDrawer shares with EntityDrawer.Tabs. */
export interface EntityDrawerFrameState extends EntityDrawerContext {
    /** The workspace is disabled as a whole (view without editable fields, or detail pending). */
    workspaceDisabled: boolean
    rail: ReactNode
    railKey: string
}

export const FrameContextBridge = createContext<EntityDrawerFrameState | null>(null)

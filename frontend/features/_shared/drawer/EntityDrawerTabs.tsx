"use client"

import { useContext, type ReactNode } from "react"
import { Link2, LayoutDashboard } from "lucide-react"
import { DrawerLayout, type DrawerLayoutTab } from "@/components/shared"
import { DocumentRelationsTab } from "@/features/documents"
import { FrameContextBridge } from "./entityDrawerFrameContext"

/** A tab of an entity drawer; `form: true` marks tabs disabled in view mode (component-entity-drawer.md §4). */
export interface EntityDrawerTab extends DrawerLayoutTab {
    form?: boolean
}

export interface EntityDrawerTabsProps {
    tabs: EntityDrawerTab[]
    activeTab?: string
    onTabChange?: (tab: string) => void
    defaultTab?: string
}

/** Tabs of an EntityDrawer: only `form` tabs are disabled in view; summary, relations and collections stay navigable. */
export function EntityDrawerTabs({ tabs, activeTab, onTabChange, defaultTab }: EntityDrawerTabsProps) {
    const frame = useContext(FrameContextBridge)
    if (!frame) throw new Error("EntityDrawer.Tabs must be rendered inside EntityDrawer")
    const layoutTabs: DrawerLayoutTab[] = tabs.map(({ form, ...tab }) => ({
        ...tab,
        content: form ? <fieldset disabled={frame.workspaceDisabled} className="contents">{tab.content}</fieldset> : tab.content,
    }))
    return (
        <DrawerLayout
            tabs={layoutTabs}
            activeTab={activeTab}
            onTabChange={onTabChange}
            defaultTab={defaultTab}
            rightRail={frame.rail ?? undefined}
            rightRailCollapsible
            rightRailStorageKey={frame.railKey}
        />
    )
}

/** Summary tab (derived data: KPIs, alerts); never editable fields. */
export function summaryTab(content: ReactNode): EntityDrawerTab {
    return { value: "resumen", label: "Resumen", icon: LayoutDashboard, content }
}

/** Relations tab (DocumentRelationsTab); hidden while the record has no id. */
export function relationsTab(label: string, id: number | null | undefined): EntityDrawerTab {
    return { value: "relaciones", label: "Relaciones", icon: Link2, hidden: !id, noPadding: true, content: <DocumentRelationsTab label={label} id={id} /> }
}

import { Settings2 } from "lucide-react"
import { createEntityActions } from "@/components/shared"
import type { AppGroup } from "@/types/entities"

/** What the record actions read (ADR-0171): a list row and the drawer's record both fit. */
export type GroupRecord = Pick<AppGroup, "id" | "name" | "kind">

export interface GroupActionsCtx {
    onEdit: (group: GroupRecord) => void
    onDelete: (id: number) => void
    onCompose: (group: GroupRecord) => void
    canChangeGroup: boolean
}

export const groupActions = createEntityActions<GroupRecord, GroupActionsCtx>(
    (item, ctx) => [
        { action: "edit", onClick: () => ctx.onEdit(item) },
        ...(item.kind === "ROLE" && ctx.canChangeGroup
            ? [{ action: "report" as const, label: "Composición", icon: Settings2, onClick: () => ctx.onCompose(item) }]
            : []),
        { action: "delete", onClick: () => ctx.onDelete(item.id) },
    ]
)

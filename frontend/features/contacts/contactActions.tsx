import { createEntityActions } from '@/components/shared'
import type { Contact } from '@/features/contacts/types'

/** What the actions read from a contact: the list row and the detail both satisfy it. */
export type ContactRecord = Pick<Contact, "id" | "name" | "is_active" | "is_default_customer" | "is_default_vendor">

export interface ContactActionsCtx {
    onEdit: (contact: ContactRecord) => void
    onArchive: (contact: ContactRecord) => void
}

export const contactActions = createEntityActions<
    ContactRecord,
    ContactActionsCtx
>((item, ctx) => [
    { action: "edit", onClick: () => ctx.onEdit(item) },
    {
        action: item.is_active ? "archive" : "restore",
        onClick: () => ctx.onArchive(item),
        visible: !item.is_default_customer && !item.is_default_vendor,
    },
])

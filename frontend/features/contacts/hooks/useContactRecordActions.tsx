"use client"

import type { ReactNode } from "react"
import { useGlobalModals } from "@/components/providers"
import { useArchiveRecordAction } from "@/features/_shared"
import type { ContactActionsCtx, ContactRecord } from "../contactActions"
import { useContactMutations } from "./useContacts"

/** Contacto: confirmation and mutation of its record actions, shared by the row and the drawer (ADR-0171). */
export function useContactRecordActions(): { ctx: ContactActionsCtx; dialogs: ReactNode } {
    const { openEntity } = useGlobalModals()
    const { archiveContact } = useContactMutations()
    const archive = useArchiveRecordAction<ContactRecord>({
        label: "contacts.contact",
        isActive: (c) => c.is_active,
        name: (c) => c.name,
        toggle: (c, is_active) => archiveContact({ id: c.id, is_active }),
    })
    return {
        ctx: { onEdit: (contact) => openEntity("contacts.contact", contact.id, contact), onArchive: archive.request },
        dialogs: archive.dialog,
    }
}

"use client"

import type { ReactNode } from "react"
import { useGlobalModals } from "@/components/providers"
import { ActionConfirmModal } from "@/components/shared"
import { useArchiveRecordAction } from "@/features/_shared"
import { useConfirmAction } from "@/hooks/useConfirmAction"
import type { DeviceActionsCtx, DeviceRecord } from "../components/deviceActions"
import type { ProviderActionsCtx, ProviderRecord } from "../components/providerActions"
import { useTerminalDevices, useTerminalProviders } from "./useTerminalProviders"

interface Options { onDeleted?: () => void }

/** Terminal de cobro: confirmation and mutation of its record actions, shared by the row and the drawer (ADR-0171). */
export function useDeviceRecordActions({ onDeleted }: Options = {}): { ctx: DeviceActionsCtx; dialogs: ReactNode } {
    const { openEntity } = useGlobalModals()
    const { deleteDevice } = useTerminalDevices()
    // The mutation hook reports the error; the drawer stays open on failure.
    const remove = useConfirmAction<DeviceRecord>(async (device) => {
        try {
            await deleteDevice(device.id)
            onDeleted?.()
        } catch { /* reported by useTerminalDevices */ }
    })
    return {
        ctx: { onEdit: (device) => openEntity("treasury.terminaldevice", device.id), onDelete: (device) => remove.requestConfirm(device) },
        dialogs: (
            <ActionConfirmModal
                open={remove.isOpen}
                onOpenChange={(open) => { if (!open) remove.cancel() }}
                onConfirm={remove.confirm}
                title="Eliminar terminal de cobro"
                description="¿Está seguro de eliminar este terminal de cobro? Se perderá el vínculo con las cajas POS."
                variant="destructive"
            />
        ),
    }
}

/** Proveedor de terminal de cobro: archive/restore (the backend refuses deletes) shared by the row and the drawer (ADR-0171). */
export function useProviderRecordActions(): { ctx: ProviderActionsCtx; dialogs: ReactNode } {
    const { openEntity } = useGlobalModals()
    const { updateProvider } = useTerminalProviders()
    const archive = useArchiveRecordAction<ProviderRecord>({
        label: "treasury.terminalprovider",
        isActive: (p) => p.is_active,
        name: (p) => p.name,
        toggle: (p, is_active) => updateProvider({ id: p.id, data: { is_active } }),
    })
    return {
        ctx: { onEdit: (provider) => openEntity("treasury.terminalprovider", provider.id), onArchive: archive.request },
        dialogs: archive.dialog,
    }
}

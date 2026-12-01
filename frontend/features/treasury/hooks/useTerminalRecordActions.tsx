"use client"

import type { ReactNode } from "react"
import { useGlobalModals } from "@/components/providers"
import { ActionConfirmModal } from "@/components/shared"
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

/** Proveedor de terminal de cobro: same as above (ADR-0171). */
export function useProviderRecordActions({ onDeleted }: Options = {}): { ctx: ProviderActionsCtx; dialogs: ReactNode } {
    const { openEntity } = useGlobalModals()
    const { deleteProvider } = useTerminalProviders()
    const remove = useConfirmAction<ProviderRecord>(async (provider) => {
        try {
            await deleteProvider(provider.id)
            onDeleted?.()
        } catch { /* reported by useTerminalProviders */ }
    })
    return {
        ctx: { onEdit: (provider) => openEntity("treasury.terminalprovider", provider.id), onDelete: (provider) => remove.requestConfirm(provider) },
        dialogs: (
            <ActionConfirmModal
                open={remove.isOpen}
                onOpenChange={(open) => { if (!open) remove.cancel() }}
                onConfirm={remove.confirm}
                title="Eliminar proveedor"
                description="¿Está seguro de eliminar este proveedor? Se perderá la configuración contable."
                variant="destructive"
            />
        ),
    }
}

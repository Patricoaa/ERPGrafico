"use client"

import { ModuleErrorPage, type ModuleErrorProps } from "@/app/(dashboard)/_components/ModuleErrorPage"

export default function InventoryError(props: ModuleErrorProps) {
    return <ModuleErrorPage title="Error en Inventario" {...props} />
}

"use client"

import { ModuleErrorPage, type ModuleErrorProps } from "@/app/(dashboard)/_components/ModuleErrorPage"

export default function PurchasingError(props: ModuleErrorProps) {
    return <ModuleErrorPage title="Error en Compras" {...props} />
}

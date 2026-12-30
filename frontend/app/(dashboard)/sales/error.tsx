"use client"

import { ModuleErrorPage, type ModuleErrorProps } from "@/app/(dashboard)/_components/ModuleErrorPage"

export default function SalesError(props: ModuleErrorProps) {
    return <ModuleErrorPage title="Error en Ventas" {...props} />
}

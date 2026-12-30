"use client"

import { ModuleErrorPage, type ModuleErrorProps } from "@/app/(dashboard)/_components/ModuleErrorPage"

export default function ProductionError(props: ModuleErrorProps) {
    return <ModuleErrorPage title="Error en Producción" {...props} />
}

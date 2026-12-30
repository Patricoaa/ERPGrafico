"use client"

import { ModuleErrorPage, type ModuleErrorProps } from "@/app/(dashboard)/_components/ModuleErrorPage"

export default function DashboardError(props: ModuleErrorProps) {
    return <ModuleErrorPage title="Error en el Módulo" {...props} />
}

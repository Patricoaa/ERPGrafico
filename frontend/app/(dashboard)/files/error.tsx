"use client"

import { ModuleErrorPage, type ModuleErrorProps } from "@/app/(dashboard)/_components/ModuleErrorPage"

export default function FilesError(props: ModuleErrorProps) {
    return <ModuleErrorPage title="Error en Archivos" {...props} />
}

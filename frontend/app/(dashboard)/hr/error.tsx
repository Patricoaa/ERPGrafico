"use client"

import { ModuleErrorPage, type ModuleErrorProps } from "@/app/(dashboard)/_components/ModuleErrorPage"

export default function HRError(props: ModuleErrorProps) {
    return <ModuleErrorPage title="Error en RRHH" {...props} />
}

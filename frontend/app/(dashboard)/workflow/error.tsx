"use client"

import { ModuleErrorPage, type ModuleErrorProps } from "@/app/(dashboard)/_components/ModuleErrorPage"

export default function WorkflowError(props: ModuleErrorProps) {
    return <ModuleErrorPage title="Error en Workflow" {...props} />
}

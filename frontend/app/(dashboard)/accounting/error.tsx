"use client"

import { ModuleErrorPage, type ModuleErrorProps } from "@/app/(dashboard)/_components/ModuleErrorPage"

export default function AccountingError(props: ModuleErrorProps) {
    return <ModuleErrorPage title="Error en Contabilidad" {...props} />
}

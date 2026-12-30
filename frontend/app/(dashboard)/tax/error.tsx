"use client"

import { ModuleErrorPage, type ModuleErrorProps } from "@/app/(dashboard)/_components/ModuleErrorPage"

export default function TaxError(props: ModuleErrorProps) {
    return <ModuleErrorPage title="Error en Impuestos" {...props} />
}

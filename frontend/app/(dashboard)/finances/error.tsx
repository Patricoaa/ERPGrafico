"use client"

import { ModuleErrorPage, type ModuleErrorProps } from "@/app/(dashboard)/_components/ModuleErrorPage"

export default function FinancesError(props: ModuleErrorProps) {
    return <ModuleErrorPage title="Error en Finanzas" {...props} />
}

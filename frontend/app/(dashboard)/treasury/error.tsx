"use client"

import { ModuleErrorPage, type ModuleErrorProps } from "@/app/(dashboard)/_components/ModuleErrorPage"

export default function TreasuryError(props: ModuleErrorProps) {
    return <ModuleErrorPage title="Error en Tesorería" {...props} />
}

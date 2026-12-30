"use client"

import { ModuleErrorPage, type ModuleErrorProps } from "@/app/(dashboard)/_components/ModuleErrorPage"

export default function SettingsError(props: ModuleErrorProps) {
    return <ModuleErrorPage title="Error en Configuración" {...props} />
}

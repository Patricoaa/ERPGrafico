"use client"

import { ModuleErrorPage, type ModuleErrorProps } from "@/app/(dashboard)/_components/ModuleErrorPage"

export default function ProfileError(props: ModuleErrorProps) {
    return <ModuleErrorPage title="Error en Perfil" {...props} />
}

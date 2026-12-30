"use client"

import { ModuleErrorPage, type ModuleErrorProps } from "@/app/(dashboard)/_components/ModuleErrorPage"

export default function ContactsError(props: ModuleErrorProps) {
    return <ModuleErrorPage title="Error en Contactos" {...props} />
}

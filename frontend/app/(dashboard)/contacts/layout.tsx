import { type Metadata } from "next"
import { PageContainer } from "@/components/shared"
import { ContactsHeader } from "./ContactsHeader"
import { ModuleGuard } from "@/components/auth/ModuleGuard"

export const metadata: Metadata = {
    title: "Contactos | ERPGrafico",
    description: "Gestión de clientes, proveedores y contactos generales.",
}

export default function ContactsLayout({ children }: { children: React.ReactNode }) {
    return (
        <ModuleGuard permission="contacts.view_dashboard_contacts">
            <PageContainer className="flex flex-col">
                <ContactsHeader />
                <div className="flex-1 min-h-0 flex flex-col">
                    {children}
                </div>
            </PageContainer>
        </ModuleGuard>
    )
}

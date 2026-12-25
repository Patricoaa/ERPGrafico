import { type Metadata } from "next"
import { PageContainer } from "@/components/shared"
import { SettingsHeader } from "./SettingsHeader"
import { SettingsContentWidth } from "./SettingsContentWidth"

export const metadata: Metadata = {
    title: "Configuración Global | ERPGrafico",
    description: "Panel de administración y parámetros transversales del sistema.",
}

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
    return (
        <PageContainer className="flex flex-col">
            <SettingsHeader />
            <div className="flex-1 min-h-0 flex flex-col">
                <SettingsContentWidth>{children}</SettingsContentWidth>
            </div>
        </PageContainer>
    )
}

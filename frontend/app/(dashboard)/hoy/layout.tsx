import { type Metadata } from "next"
import { PageContainer } from "@/components/shared"

export const metadata: Metadata = {
    title: "Hoy | ERPGrafico",
    description: "Lo que necesita tu atención al empezar, según tus permisos.",
}

export default function TodayLayout({ children }: { children: React.ReactNode }) {
    return (
        <PageContainer className="flex flex-col">
            <div className="flex-1 min-h-0 flex flex-col">
                {children}
            </div>
        </PageContainer>
    )
}

import { Suspense } from "react"
import { PageContainer, RouteLoading } from "@/components/shared"
import { TreasuryHeader } from "./TreasuryHeader"
import { createAutoMetadata } from "@/lib/auto-metadata"
import { ModuleGuard } from "@/components/auth/ModuleGuard"

export const generateMetadata = createAutoMetadata("treasury")

export default function TreasuryLayout({ children }: { children: React.ReactNode }) {
    return (
        <ModuleGuard permission="treasury.view_dashboard_treasury">
            <PageContainer className="flex flex-col">
                <TreasuryHeader />
                <div className="flex-1 min-h-0 flex flex-col">
                    <Suspense fallback={<RouteLoading />}>
                        {children}
                    </Suspense>
                </div>
            </PageContainer>
        </ModuleGuard>
    )
}

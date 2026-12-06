import { AuthGuard } from "@/components/auth"
import { DashboardChrome } from "./DashboardChrome"
import { DebugClockBanner, ErrorBoundary } from '@/components/shared'

export default function DashboardLayout({
    children,
}: {
    children: React.ReactNode
}) {
    return (
        <AuthGuard>
            <ErrorBoundary>
                <div className="flex h-screen flex-col">
                    <DebugClockBanner />
                    <DashboardChrome>
                        {children}
                    </DashboardChrome>
                </div>
            </ErrorBoundary>
        </AuthGuard>
    )
}

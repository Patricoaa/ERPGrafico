import { AuthGuard } from "@/components/auth"
import { ErrorBoundary } from '@/components/shared'
import { Toaster } from "@/components/ui/sonner"
import { POSShell } from "@/features/pos"

export default function POSLayout({
    children,
}: {
    children: React.ReactNode
}) {
    return (
        <AuthGuard>
            <ErrorBoundary>
                <div className="flex h-screen bg-background overflow-hidden font-sans">
                    <main className="flex-1 flex flex-col overflow-hidden">
                        <POSShell>
                            {children}
                        </POSShell>
                    </main>
                    {/* Abajo a la izquierda: arriba tapaba el nombre de la caja y a la derecha, los botones de cobro. */}
                    <Toaster position="bottom-left" />
                </div>
            </ErrorBoundary>
        </AuthGuard>
    )
}


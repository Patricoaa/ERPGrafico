"use client"

import { DashboardShell } from "@/components/layout/DashboardShell"
import { usePendingTasksCount } from "@/features/workflow"
import { useDocumentScanner } from "@/features/documents"

/** Cablea al shell lo que viene de features: insignia de la Bandeja y lector de códigos de documento. */
export function DashboardChrome({ children }: { children: React.ReactNode }) {
    const pendingTasksCount = usePendingTasksCount()
    useDocumentScanner()
    return <DashboardShell pendingTasksCount={pendingTasksCount}>{children}</DashboardShell>
}

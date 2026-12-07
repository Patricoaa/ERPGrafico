import { PageContainer, PageLayoutSkeleton } from "@/components/shared"

export default function DashboardLoading() {
    return (
        <PageContainer>
            <PageLayoutSkeleton
                hasToolbar
                contentType="card"
            />
        </PageContainer>
    )
}

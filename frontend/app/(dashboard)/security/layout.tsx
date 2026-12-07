import { PageContainer } from "@/components/shared"
import { SecurityHeader } from "./SecurityHeader"

export default function SecurityLayout({ children }: { children: React.ReactNode }) {
  return (
    <PageContainer className="flex flex-col">
      <SecurityHeader />
      <div className="flex-1 min-h-0 flex flex-col">
        {children}
      </div>
    </PageContainer>
  )
}

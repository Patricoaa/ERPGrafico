import type { Metadata } from "next"
import { BankPageHeader, BankCenterDashboard } from "@/features/treasury"
import { buildBankPageMetadata } from "@/features/treasury/navigation.server"

interface PageProps {
  params: Promise<{ bankId: string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { bankId } = await params
  return buildBankPageMetadata(Number(bankId), "reconciliation")
}

export default async function BankReconciliationPage({ params }: PageProps) {
  const { bankId } = await params
  const id = Number(bankId)
  return (
    <div className="h-full flex flex-col">
      <BankPageHeader bankId={id} subView="reconciliation" />
      <BankCenterDashboard bankId={id} />
    </div>
  )
}
"use client"

import { Separator } from "@/components/ui/separator"
import { Chip, fadeInClass } from "@/components/shared"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { ShoppingBag } from "lucide-react"
import { formatCurrency } from "@/lib/money"
import { purchaseLineNet } from "../../utils/purchaseTotals"
import { PricingUtils } from '@/lib/pricing-utils'
import { useVatRate } from '@/hooks/useVatRate'
import { type CheckoutLine } from "../../types"
import { cn } from "@/lib/utils"

interface PurchaseOrderSummaryCardProps {
    orderLines: CheckoutLine[]
    total: number
    dteType?: string
}

export function PurchaseOrderSummaryCard({
    orderLines,
    total,
    dteType
}: PurchaseOrderSummaryCardProps) {
    const { rate } = useVatRate()
    const taxRate = rate / 100
    const isExempt = dteType === 'FACTURA_EXENTA' || dteType === 'BOLETA_EXENTA';
    const net = isExempt ? total : PricingUtils.grossToNet(total, taxRate);
    const tax = isExempt ? 0 : PricingUtils.extractTax(total, taxRate);

    return (
        <div className="h-full flex flex-col bg-transparent">
            <div className="flex-1 overflow-auto custom-scrollbar">
                <div className="p-6 space-y-6">
                    <div className="space-y-4">
                        <h3 className="text-4xs font-bold uppercase tracking-widest text-muted-foreground/60 flex items-center gap-2">
                            <ShoppingBag className="h-4 w-4" />
                            Detalle de Productos
                        </h3>

                        <div className="space-y-4">
                            {orderLines.map((line, idx) => (
                                <div key={idx} className={cn("flex justify-between items-start gap-4", fadeInClass({ duration: 500 }))}>
                                    <div className="space-y-1.5 flex-1 min-w-0">
                                        <Tooltip>
                                            <TooltipTrigger asChild>
                                                <p className="font-medium text-sm leading-tight text-foreground/90 truncate mr-2">
                                                    {line.name}
                                                </p>
                                            </TooltipTrigger>
                                            <TooltipContent side="top">{line.name}</TooltipContent>
                                        </Tooltip>
                                        <div className="flex items-center gap-2">
                                            <Chip size="xs" intent="neutral" className="bg-muted">
                                                {line.qty || line.quantity} {line.uom_name || 'un'}
                                            </Chip>
                                        </div>
                                    </div>
                                    <p className="text-xs font-medium whitespace-nowrap pt-0.5">
                                        {formatCurrency(purchaseLineNet({ quantity: Number(line.qty || line.quantity), unitCost: Number(line.unit_cost) }))}
                                    </p>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

            <div className="p-6 bg-transparent border-t shadow-[0_-4px_20px_-10px_oklch(0.12_0.02_240_/_0.1)] space-y-3">
                <div className="flex justify-between text-xs font-bold text-muted-foreground/80">
                    <span>Subtotal Neto</span>
                    <span className="whitespace-nowrap">{formatCurrency(net)}</span>
                </div>
                {!isExempt && (
                    <div className="flex justify-between text-xs font-bold text-muted-foreground/80">
                        <span>IVA (19%)</span>
                        <span className="whitespace-nowrap">{formatCurrency(tax)}</span>
                    </div>
                )}
                <Separator className="my-2 opacity-50" />
                <div className="flex justify-between items-center pt-1">
                    <span className="text-4xs font-bold uppercase tracking-widest text-muted-foreground/60">Total Compra</span>
                    <span className="text-2xl font-bold text-destructive tracking-tighter whitespace-nowrap">
                        {formatCurrency(total)}
                    </span>
                </div>
            </div>
        </div>
    )
}

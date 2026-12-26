"use client"

import { ShoppingBasket, ShoppingCart, Zap } from "lucide-react"
import {
    CardSkeleton,
    SkeletonShell,
    StepHeader,
    SummaryActionRow,
    SummaryActions,
    SummaryLineList,
    SummaryPanel,
    SummaryPanelHeader,
    SummaryPanelLayout,
    SummaryTotal,
} from "@/components/shared"
import { SearchBar } from "@/components/selectors/ProductGridPicker"
import { Button } from "@/components/ui/button"
import { formatCurrency } from "@/lib/money"
import { POSTopBar } from "../flow/POSTopBar"

const noop = () => undefined

/** Silueta de la venta (ADR-0247): las mismas piezas que la pantalla real, con el carrito vacío con que abre. */
export function POSLayoutSkeleton() {
    return (
        <SkeletonShell isLoading ariaLabel="Cargando punto de venta" className="flex flex-1 min-h-0 flex-col overflow-hidden">
            <POSTopBar title="Punto de Venta" subtitle="Sesión" />
            <SummaryPanelLayout
                main={
                    <div className="surface-panel flex flex-1 min-h-0 flex-col p-3">
                        <div className="pb-2">
                            <StepHeader title="Productos" description="Busque o escanee los productos para agregarlos al carrito." icon={ShoppingBasket} />
                        </div>
                        <div className="pb-2">
                            <SearchBar value="" onChange={noop} />
                        </div>
                        <div className="flex-1 min-h-0 overflow-hidden">
                            <CardSkeleton variant="product" count={12} gridClassName="grid-cols-2 gap-3 pb-2 lg:grid-cols-4" />
                        </div>
                    </div>
                }
                summary={
                    <SummaryPanel>
                        <SummaryPanelHeader title="Carrito" count={0} />
                        <SummaryLineList
                            isEmpty
                            empty={
                                <>
                                    <ShoppingCart className="size-12" aria-hidden />
                                    <p className="text-lg font-bold tracking-tight">El carrito está vacío</p>
                                </>
                            }
                        />
                        <SummaryTotal total={formatCurrency(0)} />
                        <SummaryActions>
                            <Button type="button" className="h-16 w-full gap-2 rounded-sm text-lg font-black">
                                <Zap className="size-6" aria-hidden />
                                Venta rápida · Boleta
                            </Button>
                            <SummaryActionRow>
                                <Button type="button" variant="outline" className="h-control-touch rounded-sm text-base font-medium">Configurar pedido</Button>
                                <Button type="button" variant="outline" className="h-control-touch rounded-sm text-base font-medium">Continuar en otro equipo</Button>
                            </SummaryActionRow>
                        </SummaryActions>
                    </SummaryPanel>
                }
            />
        </SkeletonShell>
    )
}

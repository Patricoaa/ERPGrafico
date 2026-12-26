"use client"

import { useMemo } from "react"
import { getChartPalette } from "@/lib/chart-colors"
import { ChartLegend, PieChart } from "@/components/shared"
import { usePartners } from "@/features/contacts"
import { formatPercent } from "@/lib/money"

/** Ocupa el sitio del gráfico mientras llega, bajo la silueta de `PartnerParticipationView`. */
const PLACEHOLDER_DATA = [{ partnerId: 0, id: "—", value: 1, color: "var(--muted)" }]

/**
 * Distribución del capital entre los socios según su participación registrada (la misma de la evolución histórica),
 * con la del socio de la ficha destacada.
 */
export function PartnerParticipationPanel({ partnerId }: { partnerId: number }) {
    const { partners, isLoading } = usePartners()
    const data = useMemo(() => {
        if (isLoading) return PLACEHOLDER_DATA
        const palette = getChartPalette()
        return (partners ?? [])
            .map((p) => ({ partnerId: p.id, id: p.name, value: Number(p.partner_equity_percentage) || 0 }))
            .filter((d) => d.value > 0)
            .map((d, i) => ({ ...d, color: d.partnerId === partnerId ? "var(--primary)" : palette[i % palette.length] }))
    }, [isLoading, partners, partnerId])
    const own = data.find((d) => d.partnerId === partnerId)
    const ownValue = own?.value ?? 0

    return (
        <div className="flex min-w-0 flex-col">
            <div className="h-52">
                <PieChart
                    data={data}
                    activeId={own?.id}
                    activeOuterRadiusOffset={14}
                    activeInnerRadiusOffset={8}
                    innerRadius={0.55}
                    padAngle={1.5}
                    cornerRadius={4}
                    borderWidth={1.5}
                    borderColor={{ theme: "background" }}
                    enableArcLabels={false}
                    enableArcLinkLabels={false}
                    legends={[]}
                    margin={{ top: 12, right: 20, bottom: 12, left: 20 }}
                    centerLabel={{ value: `${ownValue}%`, label: "Participación" }}
                    ariaLabel={`Distribución del capital: la participación del socio es ${ownValue}%`}
                    renderTooltip={(datum) => (
                        <div className="flex items-center gap-2">
                            <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: datum.color }} />
                            <span className="font-medium">{String(datum.label ?? datum.id)}</span>
                            <span className="text-sm font-normal">{formatPercent(datum.value, 1)}</span>
                        </div>
                    )}
                />
            </div>
            <div className="flex min-h-10 items-center justify-center pt-2">
                <ChartLegend items={data.map((d) => ({ label: d.id, color: d.color }))} />
            </div>
        </div>
    )
}

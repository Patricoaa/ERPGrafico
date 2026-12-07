"use client"

import type React from "react";
import { useMemo } from "react"
import dynamic from "next/dynamic"
import { Skeleton } from "@/components/ui/skeleton"
import type { BarDatum, BarLegendProps } from "@nivo/bar"
import { formatMoney, formatQuantity } from "@/lib/money"
import {
    nivoTheme,
    barDefaults,
    premiumTooltipClass,
    getCssChartColors,
} from "../AnalyticsPanel/nivo-theme"

const LazyBar = dynamic(() => import("@nivo/bar").then((m) => ({ default: m.ResponsiveBar })), {
    ssr: false,
    loading: () => <Skeleton className="h-full w-full rounded-md" />,
})

export interface BarChartProps {
    data: Record<string, unknown>[]
    keys: string[]
    indexBy: string
    renderTooltip?: (datum: {
        id: string | number
        value: number
        indexValue: string | number
        color: string
    }) => React.ReactNode
    tooltipFormat?: "currency" | "number" | ((value: number) => string)
    colors?: unknown
    padding?: number
    borderRadius?: number
    enableGridX?: boolean
    enableGridY?: boolean
    groupMode?: "grouped" | "stacked"
    layout?: "horizontal" | "vertical"
    valueFormat?: string
    legends?: unknown[]
    margin?: { top: number; right: number; bottom: number; left: number }
    /** Accessible name for screen readers. Falls back to an auto-generated summary. */
    ariaLabel?: string
    /** Bar click (analytics drill-down). */
    onClick?: (datum: { indexValue: string | number }) => void
    [key: string]: unknown
}

function formatTooltipValue(value: number, format?: "currency" | "number" | ((value: number) => string)): string {
    if (format === "currency") return formatMoney(value)
    if (format === "number") return formatQuantity(value)
    if (typeof format === "function") return format(value)
    return formatQuantity(value)
}

export function BarChart({
    data,
    keys,
    indexBy,
    renderTooltip,
    tooltipFormat,
    colors,
    padding,
    borderRadius,
    enableGridX,
    enableGridY,
    groupMode,
    layout,
    legends,
    margin,
    ariaLabel,
    ...rest
}: BarChartProps) {
    const chartColors = useMemo(() => getCssChartColors(), [])

    return (
        <div role="img" aria-label={ariaLabel ?? `Gráfico de barras, ${keys.length} series`} className="h-full w-full">
            <LazyBar
            {...barDefaults}
            data={data as unknown as readonly BarDatum[]}
            keys={keys}
            indexBy={indexBy}
            colors={(colors ?? chartColors) as string | string[]}
            padding={padding ?? barDefaults.padding}
            borderRadius={borderRadius ?? barDefaults.borderRadius}
            enableGridX={enableGridX ?? barDefaults.enableGridX}
            enableGridY={enableGridY ?? barDefaults.enableGridY}
            groupMode={groupMode}
            layout={layout}
            legends={legends as unknown as readonly BarLegendProps[] | undefined}
            margin={margin}
            theme={nivoTheme}
            tooltip={({ id, value, indexValue, color }: { id: string | number; value: number; indexValue: string | number; color: string }) => (
                <div className={premiumTooltipClass}>
                    {renderTooltip ? (
                        renderTooltip({ id, value, indexValue, color })
                    ) : (
                        <>
                            <span className="font-medium">{String(indexValue)}</span>
                            <span className="ml-2 font-bold">{formatTooltipValue(value, tooltipFormat)}</span>
                        </>
                    )}
                </div>
            )}
            {...rest as Record<string, unknown>}
        />
        </div>
    )
}

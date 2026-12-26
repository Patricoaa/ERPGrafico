"use client"

import { useMemo } from "react"
import { ChartSection } from "@/components/shared"
import { getChartPalette } from "@/lib/chart-colors"
import { formatMoney, formatQuantity, formatPercent } from "@/lib/money"
import type { CostsBomLine, CostsRealMaterial } from "./costs.types"

const percent = (value: number) => `${formatPercent(value, 1)}`

/** Below this share a segment is too narrow to carry its label (it keeps the tooltip). */
const MIN_LABEL_SHARE = 9

const quantity = (line: CostsBomLine) =>
    `${formatQuantity(line.qty_display)} ${line.qty_display === 1 ? line.uom_singular : line.uom_plural}`

interface CompositionItem {
    id: number
    name: string
    share_pct: number
    cost: number
    /** What goes after the name, e.g. «× 2 kg». */
    quantity: string
    outsourced?: boolean
}

/** Stacked bar of each item's share of the unit cost, with its figures below. */
function CostComposition({ title, ariaPrefix, items, footnote }: { title: string; ariaPrefix: string; items: CompositionItem[]; footnote?: string }) {
    const palette = useMemo(() => getChartPalette(), [])
    const ranked = useMemo(() => [...items].sort((a, b) => b.cost - a.cost), [items])
    const color = (index: number) => palette[index % palette.length]

    return (
        <ChartSection title={title}>
            <div className="flex flex-col gap-4">
                <div
                    role="img"
                    aria-label={`${ariaPrefix}: ${ranked.map((l) => `${l.name} ${percent(l.share_pct)}`).join(", ")}`}
                    className="flex h-6 w-full gap-px overflow-hidden rounded-md bg-muted"
                >
                    {ranked.map((line, index) => (
                        <span
                            key={line.id}
                            title={`${line.name} · ${percent(line.share_pct)}`}
                            className="grid h-full min-w-px place-content-center overflow-hidden text-3xs font-semibold tabular-nums text-background"
                            style={{ width: `${line.share_pct}%`, backgroundColor: color(index) }}
                        >
                            {line.share_pct >= MIN_LABEL_SHARE && percent(line.share_pct)}
                        </span>
                    ))}
                </div>
                <ul className="flex flex-col divide-y divide-border/60">
                    {ranked.map((line, index) => (
                        <li key={line.id} className="grid grid-cols-[1fr_auto] items-center gap-x-4 py-1.5 text-xs">
                            <span className="flex min-w-0 items-center gap-2">
                                <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color(index) }} aria-hidden="true" />
                                <span className="truncate font-medium">{line.name}</span>
                                <span className="shrink-0 text-muted-foreground">× {line.quantity}</span>
                                {line.outsourced && <span className="shrink-0 text-3xs uppercase tracking-wider text-muted-foreground">Tercerizado</span>}
                            </span>
                            <span className="tabular-nums text-muted-foreground">{formatMoney(line.cost)}</span>
                        </li>
                    ))}
                </ul>
                {footnote && <p className="text-xs text-muted-foreground">{footnote}</p>}
            </div>
        </ChartSection>
    )
}

/** "Composición de la LdM": the recipe valued at today's costs. */
export function LdmComposition({ lines, costRange }: { lines: CostsBomLine[]; costRange?: { min: number; max: number } | null }) {
    const items = useMemo(
        () => lines.map((l) => ({ id: l.component_id, name: l.name, share_pct: l.share_pct, cost: l.cost, quantity: quantity(l), outsourced: l.is_outsourced })),
        [lines],
    )
    return (
        <CostComposition
            title="Composición de la LdM"
            ariaPrefix="Composición del costo de la LdM"
            items={items}
            footnote={costRange ? `Con equivalentes: ${formatMoney(costRange.min)} – ${formatMoney(costRange.max)} por unidad. Solo informativo: el costo estándar es el del primario.` : undefined}
        />
    )
}

/** "Materiales del costo real": what each material contributed to the average real cost per unit of the period's orders. */
export function RealMaterialsComposition({ materials }: { materials: CostsRealMaterial[] }) {
    const items = useMemo(
        () => materials.map((m) => ({ id: m.component_id, name: m.name, share_pct: m.share_pct, cost: m.cost, quantity: `${formatQuantity(m.qty_per_unit, m.qty_per_unit < 1 ? 4 : 2)} ${m.uom}` })),
        [materials],
    )
    return <CostComposition title="Materiales del costo real" ariaPrefix="Aporte de cada material al costo real promedio" items={items} />
}

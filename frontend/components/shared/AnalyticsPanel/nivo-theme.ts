export const nivoTheme = {
    axis: {
        ticks: {
            text: { fontSize: 10, fontFamily: "inherit", fill: "var(--muted-foreground)" },
            line: { strokeWidth: 0 },
        },
    },
    grid: {
        line: { stroke: "transparent", strokeWidth: 0 },
    },
    // Sin `fill` explícito Nivo pinta el texto con su color por defecto (negro): ilegible en oscuro.
    text: { fontFamily: "inherit", fill: "var(--muted-foreground)" },
    labels: {
        text: { fontSize: 10, fontFamily: "inherit", fill: "var(--foreground)" },
    },
    legends: {
        text: { fontSize: 10, fontFamily: "inherit", fill: "var(--muted-foreground)" },
    },
}

export const pieDefaults = {
    innerRadius: 0.4,
    padAngle: 4,
    cornerRadius: 6,
    activeOuterRadiusOffset: 8,
    activeInnerRadiusOffset: 4,
    borderWidth: 3,
    borderColor: { theme: "background" },
    enableArcLinkLabels: false,
    enableArcLabels: true,
    arcLabelsRadiusOffset: 0.7,
    arcLabelsSkipAngle: 15,
}

export const barDefaults = {
    padding: 0.25,
    borderRadius: 6,
    enableGridX: false,
    enableGridY: false,
}

export const lineDefaults = {
    curve: "monotoneX" as const,
    lineWidth: 3,
    pointSize: 6,
    pointBorderWidth: 2,
    pointBorderColor: { from: "serieColor" },
    enableArea: true,
    areaOpacity: 0.08,
    enablePointLabel: false,
    useMesh: true,
    crosshairType: "cross" as const,
}

export const premiumTooltipClass =
    "bg-popover text-popover-foreground border border-border rounded-md px-3 py-2 text-xs shadow-floating whitespace-nowrap"

import { getChartPalette } from "@/lib/chart-colors"

export function getCssChartColors(variant?: "pie"): string[] {
    return variant === "pie" ? getPieChartColors() : getChartPalette()
}

// ── Pie variant: desaturate palette for better readability on small slices ──

function desaturateOklch(val: string): string {
    return val.replace(
        /oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)/,
        (_, l: string, c: string, h: string) =>
            `oklch(${l} ${(parseFloat(c) * 0.55).toFixed(3)} ${h})`,
    )
}

/** Same as getCssChartColors but with chroma reduced for pie slices */
export function getPieChartColors(): string[] {
    return getChartPalette().map((v) => v.startsWith("oklch(") ? desaturateOklch(v) : v)
}

// ── Card presets (centralized aesthetics for ChartCard context) ──

export const cardBarDefaults = {
    margin: { top: 8, right: 8, bottom: 24, left: 40 },
    padding: 0.3,
    borderRadius: 6,
    enableGridX: false,
    enableGridY: false,
}

export const cardLineDefaults = {
    margin: { top: 8, right: 8, bottom: 24, left: 40 },
    lineWidth: 2,
    pointSize: 0,
    enableArea: true,
    areaOpacity: 0.06,
    enablePointLabel: false,
    useMesh: true,
    crosshairType: "cross" as const,
}

export const cardPieDefaults = {
    margin: { top: 8, right: 8, bottom: 8, left: 8 },
    innerRadius: 0.55,
    padAngle: 1.5,
    cornerRadius: 4,
    borderWidth: 1.5,
    borderColor: { theme: "background" },
    enableArcLinkLabels: false,
    enableArcLabels: true,
    arcLabelsRadiusOffset: 0.65,
    arcLabelsSkipAngle: 12,
    arcLabelsFont: { fontWeight: 700 as const },
}

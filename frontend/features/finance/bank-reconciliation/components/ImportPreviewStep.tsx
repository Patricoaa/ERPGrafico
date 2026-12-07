"use client"

import type React from "react"
import { formatCurrency } from "@/lib/money"
import { CheckCircle2, Calendar, FileText, DollarSign, Wallet } from "lucide-react"
import { Banner, Section, fadeInClass } from "@/components/shared"
import { Collection, useEntityCollection } from "@/components/entity-view"
import { importWarningEntity, importWarningViews, type ImportWarning } from "../entity-view/importWarning.entity"
import { cn } from "@/lib/utils"

export interface DryRunWarning {
    line: number | null
    message: string
}

export interface DryRunResult {
    total_lines: number
    period_start: string | null
    period_end: string | null
    opening_balance: string
    closing_balance: string
    is_duplicate: boolean
    errors: string[]
    warnings: DryRunWarning[]
    can_import: boolean
}

interface ImportPreviewStepProps {
    data: DryRunResult | null
    isLoading: boolean
}

function MetricCard({ title, value, icon: Icon, subtitle }: { title: string, value: string | React.ReactNode, icon: React.ElementType, subtitle?: string }) {
    return (
        <div className="flex items-center p-4 bg-background border border-border/40 rounded-md shadow-card">
            <div className="p-3 bg-muted/50 rounded-full mr-4">
                <Icon className="h-5 w-5 text-muted-foreground" />
            </div>
            <div>
                <p className="text-xs font-bold uppercase text-muted-foreground">{title}</p>
                <div className="text-lg font-black tracking-tight mt-0.5">{value}</div>
                {subtitle && <p className="text-3xs uppercase text-muted-foreground mt-0.5">{subtitle}</p>}
            </div>
        </div>
    )
}

export default function ImportPreviewStep({ data, isLoading }: ImportPreviewStepProps) {
    if (isLoading) {
        return (
            <div className="p-8 flex flex-col items-center justify-center space-y-4 animate-pulse">
                <div className="h-12 w-12 rounded-full border-4 border-muted border-t-primary animate-spin" />
                <p className="text-sm font-bold uppercase text-muted-foreground">Validando cartola...</p>
            </div>
        )
    }

    if (!data) return null

    const hasWarnings = data.warnings.length > 0
    const hasErrors = data.errors.length > 0

    return (
        <div className={cn("px-4 pb-4 pt-2 space-y-6", fadeInClass({ from: "right", distance: 4, duration: 500 }))}>
            <Section.Header spaced title="Resumen de la Cartola" icon={FileText} />

            {data.is_duplicate && (
                <Banner tone="warning" bleed="md" title="Archivo duplicado">
                    Este archivo exacto ya ha sido importado anteriormente. Puedes continuar si se trata de una rectificación, pero ten cuidado con duplicar transacciones.
                </Banner>
            )}

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <MetricCard
                    title="Líneas Válidas"
                    value={data.total_lines}
                    icon={FileText}
                />
                <MetricCard
                    title="Período"
                    value={
                        data.period_start === data.period_end
                            ? data.period_start || "N/A"
                            : `${data.period_start} al ${data.period_end}`
                    }
                    icon={Calendar}
                />
                <MetricCard
                    title="Balance Inicial"
                    value={formatCurrency(parseFloat(data.opening_balance))}
                    icon={DollarSign}
                />
                <MetricCard
                    title="Balance Final"
                    value={formatCurrency(parseFloat(data.closing_balance))}
                    icon={Wallet}
                />
            </div>

            <Section.Header spaced title="Resultados de Validación" icon={CheckCircle2} />

            {hasErrors ? (
                <Banner tone="destructive" bleed="md" title="Error bloqueante">
                    La cartola contiene errores críticos y no puede ser importada en su estado actual.
                    <ul className="list-disc pl-5 mt-2 space-y-1">
                        {data.errors.map((err, i) => <li key={i}>{err}</li>)}
                    </ul>
                </Banner>
            ) : hasWarnings ? (
                <Banner tone="warning" bleed="md" title="Advertencias">
                    La cartola puede ser importada, pero se encontraron inconsistencias menores. Verifica la tabla de abajo.
                </Banner>
            ) : (
                <Banner tone="success" bleed="md" title="Validación exitosa">
                    Todo parece estar en orden. La cartola puede ser importada.
                </Banner>
            )}

            {hasWarnings && (
                <div className="rounded-md border border-border/40 overflow-hidden bg-background">
                    <WarningTable warnings={data.warnings} />
                </div>
            )}
        </div>
    )
}

function WarningTable({ warnings }: { warnings: DryRunWarning[] }) {
    const collection = useEntityCollection(
        importWarningEntity,
        { rows: warnings as ImportWarning[] },
        { pagination: { mode: "none" } }
    )
    return (
        <Collection.Root collection={collection} label="Advertencias de importación">
            <Collection.View table={importWarningViews.table} />
        </Collection.Root>
    )
}

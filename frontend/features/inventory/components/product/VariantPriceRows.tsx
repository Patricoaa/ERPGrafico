"use client"

import { useState } from "react"
import { TableCell, TableRow } from "@/components/ui/table"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { MoneyDisplay, StatusBadge } from "@/components/shared"
import type { Product } from "@/types/entities"
import { variantLabel, toBase, type VariantPrices } from "./useVariantPrices"

const MODES = [["INHERIT", "Hereda"], ["SURCHARGE", "Recargo"], ["FIXED", "Propio"]] as const

function ModeToggle({ value, onChange, label, templateOpen, disabled }: {
    value: string
    onChange: (mode: string) => void
    label: string
    /** Con la plantilla en precio abierto no hay base sobre la que sumar un recargo. */
    templateOpen: boolean
    disabled?: boolean
}) {
    return (
        <ToggleGroup type="single" variant="segmented" value={value} onValueChange={(mode) => mode && onChange(mode)} aria-label={label} disabled={disabled}>
            {MODES.map(([mode, text]) => (
                <ToggleGroupItem key={mode} value={mode} disabled={mode === "SURCHARGE" && templateOpen && value !== mode} className="h-control-xs px-3 text-xs">
                    {text}
                </ToggleGroupItem>
            ))}
        </ToggleGroup>
    )
}

/** Título de un grupo de filas: separa los precios de las variantes de las reglas de precio. */
export function PriceGroupRow({ title, description, columns }: { title: string; description: string; columns: number }) {
    return (
        <TableRow className="bg-muted/50 hover:bg-muted/50">
            <TableCell colSpan={columns} className="px-3 py-2 text-left">
                <span className="text-sm font-semibold">{title}</span>
                <p className="text-xs text-muted-foreground">{description}</p>
            </TableCell>
        </TableRow>
    )
}

/** Una fila por variante, bajo el precio base: hereda, suma un recargo o tiene precio propio. */
export function VariantPriceSection({ prices, columns, disabled }: { prices: VariantPrices; columns: number; disabled?: boolean }) {
    const templateOpen = prices.templateBase?.mode !== "FIXED"
    return (
        <>
            <PriceGroupRow
                title="Precio de cada variante"
                description="Lo que cuesta una unidad: el precio base, el base más un recargo, o uno propio."
                columns={columns}
            />
            {prices.variants.map((v) => {
                const base = prices.baseOf(v)
                const price = prices.priceOf(v)
                const error = prices.errorOf(v)
                const label = variantLabel(v)
                // Una variante no es una regla: sin vigencia, y con estado solo si algo le impide venderse.
                const status = v.can_be_sold === false ? "VARIANT_NOT_FOR_SALE" : price === 0 || (base.mode === "FIXED" && !(base.gross > 0)) ? "VARIANT_NO_PRICE" : null
                return (
                    <TableRow key={v.id} data-variant-row={v.id} className="hover:bg-primary/5">
                        <TableCell className="p-2">
                            <Checkbox checked={prices.selected.has(v.id)} onCheckedChange={() => prices.toggle(v.id)} aria-label={`Elegir ${label}`} disabled={disabled} />
                        </TableCell>
                        <TableCell className="p-2 pl-6 text-left">
                            <span className="font-medium">{label}</span>
                            {v.internal_code && <p className="font-mono text-xs text-muted-foreground">{v.internal_code}</p>}
                        </TableCell>
                        <TableCell className="p-2 text-left">
                            <ModeToggle value={base.mode} onChange={(mode) => prices.setMode(v, mode)} label={`Precio de ${label}`} templateOpen={templateOpen} disabled={disabled} />
                        </TableCell>
                        <TableCell className="p-2 text-right">
                            {base.mode === "INHERIT" ? (
                                price === null
                                    ? <span className="text-sm text-muted-foreground">Se pide en la venta</span>
                                    : <MoneyDisplay amount={price} inline />
                            ) : (
                                <div className="ml-auto flex w-36 flex-col items-end gap-1">
                                    <div className="flex items-center gap-1.5">
                                        {base.mode === "SURCHARGE" && <span className="text-sm text-muted-foreground">+</span>}
                                        <Input
                                            type="number"
                                            step="1"
                                            className="h-control-sm text-right"
                                            aria-label={`${base.mode === "SURCHARGE" ? "Recargo" : "Precio"} de ${label}`}
                                            aria-invalid={!!error}
                                            value={base.gross ? String(base.gross) : ""}
                                            disabled={disabled}
                                            onChange={(e) => prices.setAmount(v, Number(e.target.value) || 0)}
                                        />
                                    </div>
                                    {base.mode === "SURCHARGE" && (
                                        <span className="text-xs text-muted-foreground">Queda en {price === null ? "—" : <MoneyDisplay amount={price} inline />}</span>
                                    )}
                                </div>
                            )}
                            {error && <p role="alert" className="mt-1 text-xs font-medium text-destructive">{error}</p>}
                        </TableCell>
                        <TableCell className="p-2" />
                        <TableCell className="p-2 text-center">{status && <StatusBadge status={status} />}</TableCell>
                        <TableCell className="p-2" />
                    </TableRow>
                )
            })}
            {prices.variants.length === 0 && (
                <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={columns} className="p-3 text-center text-sm text-muted-foreground">Este producto aún no tiene variantes activas.</TableCell>
                </TableRow>
            )}
        </>
    )
}

/** Acción en bloque sobre las variantes elegidas. */
export function VariantPriceBar({ prices, disabled }: { prices: VariantPrices; disabled?: boolean }) {
    const [mode, setMode] = useState("INHERIT")
    const [amount, setAmount] = useState("")
    const chosen = prices.variants.filter((v) => prices.selected.has(v.id))
    if (chosen.length === 0) return null
    const gross = Math.round(Number(amount) || 0)
    const canApply = !disabled && (mode === "INHERIT" || (mode === "FIXED" ? gross > 0 : gross !== 0))
    const apply = () => {
        prices.setBases(chosen.map((v): [Product, ReturnType<typeof toBase>] => [v, toBase(mode, gross, prices.baseOf(v).id)]))
        prices.clear()
    }
    return (
        <div role="group" aria-label="Precio de las variantes elegidas" className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-muted/30 px-3 py-2">
            <strong className="text-sm">{chosen.length === 1 ? "1 variante" : `${chosen.length} variantes`}</strong>
            {chosen.length < prices.variants.length && (
                <Button type="button" variant="ghost" size="sm" onClick={prices.selectAll}>Elegir las {prices.variants.length}</Button>
            )}
            <ModeToggle value={mode} onChange={setMode} label="Precio para las elegidas" templateOpen={prices.templateBase?.mode !== "FIXED"} disabled={disabled} />
            {mode !== "INHERIT" && (
                <Input type="number" step="1" className="h-control-sm w-32 text-right" placeholder="Monto" aria-label="Monto para las elegidas" value={amount} disabled={disabled} onChange={(e) => setAmount(e.target.value)} />
            )}
            <Button type="button" variant="outline" size="sm" disabled={!canApply} onClick={apply}>Aplicar</Button>
            <Button type="button" variant="ghost" size="sm" className="ml-auto" onClick={prices.clear}>Quitar selección</Button>
        </div>
    )
}

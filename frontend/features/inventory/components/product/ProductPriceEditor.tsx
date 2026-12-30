"use client"

// ADR-0163/0164: precio base (Fijo | Abierto) y ajustes del producto en un solo componente: una
// tabla cuya primera fila es la base y las siguientes sus ajustes, dentro del formulario RHF del
// producto. Nada se guarda aquí: todo viaja en `pricing` con el submit del
// producto. No hay acción de borrar (las reglas se desactivan) ni drawer anidado.

import { Fragment, useMemo, useRef, useState } from "react"
import { useController, useFieldArray, useFormState, useWatch, type Control } from "react-hook-form"
import { ChevronDown, ChevronRight, Power, RotateCcw, Tags } from "lucide-react"
import { TableBody, TableCell, TableRow } from "@/components/ui/table"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { ActionConfirmModal, FormLineItemsTable, IconButton, MoneyDisplay, StatusBadge } from "@/components/shared"
import { Input } from "@/components/ui/input"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useVatRate } from "@/hooks/useVatRate"
import { cn } from "@/lib/utils"
import { netFromGross } from "@/lib/vat"
import type { PricingAdjustmentRead } from "@/types/entities"
import { PricingRuleFieldsSection, type PricingRuleUoM } from "../pricing/PricingRuleFieldsSection"
import type { PricingAdjustmentFormValues, ProductFormValues } from "./schema"
import { RuleScopeSection } from "./RuleScopeSection"
import { useVariantPrices, variantLabel, type VariantPrices } from "./useVariantPrices"
import { PriceGroupRow, VariantPriceBar, VariantPriceSection } from "./VariantPriceRows"
import { businessToday } from "@/lib/business-date"

export interface ProductPriceEditorProps {
    control: Control<ProductFormValues>
    uoms: PricingRuleUoM[]
    /** Unidad base del producto: unidad de la BASE y por defecto de los ajustes nuevos. */
    productUomId: number | null
    /** Reglas heredadas (categoría, plantilla), solo lectura. */
    inherited: PricingAdjustmentRead[]
    /** Plantilla con variantes: sus precios van en la misma tabla, bajo el precio base (#851). */
    templateId?: number | null
    disabled?: boolean
}

/** Lo que necesita el resumen de una regla: fila del formulario o heredada de la lectura. */
interface RuleLike {
    operator: PricingAdjustmentRead["operator"]
    min_quantity: string | number
    max_quantity?: string | number | null
    rule_type: PricingAdjustmentRead["rule_type"]
    fixed_price_gross?: string | number | null
    discount_percentage?: string | number | null
    start_date?: string | null
    end_date?: string | null
    active?: boolean
}

const OPERATOR_SYMBOL: Record<PricingAdjustmentRead["operator"], string> = {
    GE: "≥", GT: ">", LE: "≤", LT: "<", EQ: "=", BT: "entre",
}

function conditionLabel(rule: RuleLike, uomName: string | undefined): string {
    const unit = uomName ? `${uomName} ` : ""
    if (rule.operator === "BT") return `${unit}${Number(rule.min_quantity)}–${Number(rule.max_quantity ?? 0)}`
    return `${unit}${OPERATOR_SYMBOL[rule.operator]} ${Number(rule.min_quantity)}`
}

function validityLabel(rule: RuleLike): string {
    if (!rule.start_date && !rule.end_date) return "Siempre"
    return `${rule.start_date ?? "…"} – ${rule.end_date ?? "…"}`
}

function ruleStatus(rule: RuleLike, today: string): "RULE_ACTIVE" | "RULE_INACTIVE" | "RULE_EXPIRED" | "RULE_SCHEDULED" {
    if (rule.active === false) return "RULE_INACTIVE"
    if (rule.end_date && rule.end_date < today) return "RULE_EXPIRED"
    if (rule.start_date && rule.start_date > today) return "RULE_SCHEDULED"
    return "RULE_ACTIVE"
}

function RuleValue({ rule }: { rule: RuleLike }) {
    if (rule.rule_type === "DISCOUNT_PERCENTAGE") return <span>−{Number(rule.discount_percentage ?? 0)} %</span>
    return (
        <span className="inline-flex items-center gap-1">
            {rule.rule_type === "PACKAGE_FIXED" ? "Paquete" : "Fijo"} <MoneyDisplay amount={rule.fixed_price_gross} inline />
        </span>
    )
}

const PRICE_COLUMNS = [
    { header: "", width: "w-[40px]" },
    { header: "Nombre", align: "left" as const },
    { header: "Condición", align: "left" as const },
    { header: "Valor", align: "right" as const },
    { header: "Vigencia" },
    { header: "Estado" },
    { header: "", width: "w-[50px]" },
]

/** Con variantes carga las de la plantilla; sin ellas no consulta nada. */
export function ProductPriceEditor(props: ProductPriceEditorProps) {
    return props.templateId ? <EditorWithVariants {...props} templateId={props.templateId} /> : <PriceEditorBody {...props} prices={null} />
}

function EditorWithVariants(props: ProductPriceEditorProps & { templateId: number }) {
    return <PriceEditorBody {...props} prices={useVariantPrices(props.control, props.templateId)} />
}

function PriceEditorBody({ control, uoms, productUomId, inherited, disabled, prices }: ProductPriceEditorProps & { prices: VariantPrices | null }) {
    const { multiplier, rate } = useVatRate()
    const { field: baseField, fieldState: baseState } = useController({ control, name: "pricing.base" })
    const { fields, append, update } = useFieldArray({ control, name: "pricing.adjustments", keyName: "_key" })
    const adjustments = useWatch({ control, name: "pricing.adjustments" }) ?? []
    const { errors } = useFormState({ control, name: "pricing" })
    // Filas cuya expansión el usuario invirtió (por `_key`): una fila nueva (sin id) abre por defecto.
    const [toggled, setToggled] = useState<Set<string>>(new Set())
    const [confirmOpen, setConfirmOpen] = useState(false)
    const lastGross = useRef<number>(baseField.value?.mode === "FIXED" ? baseField.value.gross : 0)

    const today = businessToday()
    const base = baseField.value
    const mode = base?.mode ?? "FIXED"
    const uomName = (id: number | null | undefined) => uoms.find((u) => u.id === id)?.name
    const uomCategoryId = useMemo(() => uoms.find((u) => u.id === productUomId)?.category, [uoms, productUomId])
    const baseId = base?.id !== undefined ? { id: base.id } : {}
    const gross = base?.mode === "FIXED" ? base.gross : 0
    const net = gross > 0 ? netFromGross(gross, multiplier) : 0
    const adjustmentErrors = errors.pricing?.adjustments
    const baseFieldErrors = baseState.error as { gross?: { message?: string }; mode?: { message?: string } } | undefined
    const baseError = baseState.error?.message ?? baseFieldErrors?.gross?.message
    // Errores sin campo propio (`pricing`, `pricing.base.mode`) se muestran bajo «Precio base».
    const sectionError = errors.pricing?.message ?? baseFieldErrors?.mode?.message
        ?? (mode === "OPEN" ? baseState.error?.message : undefined)

    const setOpen = () => {
        baseField.onChange({ ...baseId, mode: "OPEN" })
    }

    const changeMode = (next: string) => {
        if (next === mode) return
        if (next === "OPEN") {
            if (adjustments.some((a) => a.active)) {
                setConfirmOpen(true)
                return
            }
            setOpen()
        } else if (next === "FIXED") {
            baseField.onChange({ ...baseId, mode: "FIXED", gross: lastGross.current })
        }
    }

    const deactivateAllAndOpen = () => {
        adjustments.forEach((a, i) => { if (a.active) update(i, { ...a, active: false }) })
        setOpen()
        setConfirmOpen(false)
    }

    const toggleExpanded = (key: string) => setToggled((prev) => {
        const next = new Set(prev)
        if (next.has(key)) next.delete(key)
        else next.add(key)
        return next
    })

    const addAdjustment = () => {
        const row: PricingAdjustmentFormValues = {
            name: "", uom: productUomId, operator: "GE", min_quantity: "1", max_quantity: null,
            rule_type: "FIXED", fixed_price_gross: null, discount_percentage: null,
            start_date: null, end_date: null, priority: 0, active: true, variants: null,
        }
        append(row)
    }

    const isOpenPrice = mode === "OPEN"
    /** A qué variantes vale una regla de la plantilla: las elegidas, o todas menos las de precio propio. */
    const scopeOf = (rule: { variants?: number[] | null }): string | null => {
        if (!prices || prices.variants.length === 0) return null
        if (rule.variants) {
            const names = prices.variants.filter((v) => rule.variants?.includes(v.id)).map(variantLabel)
            if (names.length === 0) return "Sin variantes elegidas"
            return `Solo para ${names.slice(0, 3).join(", ")}${names.length > 3 ? ` y ${names.length - 3} más` : ""}`
        }
        if (prices.ownPriced.length === 0) return "Vale para todas las variantes"
        return `No vale para ${prices.ownPriced.map(variantLabel).join(", ")}: precio propio`
    }

    return (
        <div className="space-y-6">
            <FormLineItemsTable
                frame="none"
                icon={Tags}
                title="Precio de venta"
                subtitle={isOpenPrice ? "Abierto" : fields.length ? `${fields.length} ${fields.length === 1 ? "regla" : "reglas"}` : undefined}
                columns={PRICE_COLUMNS}
                onAdd={addAdjustment}
                addButtonText="Regla de precio"
                disabledAdd={isOpenPrice}
            >
                <TableBody>
                    <TableRow className="bg-primary/[0.03] hover:bg-primary/[0.03]">
                        <TableCell colSpan={2} className="px-3 py-2 text-left">
                            <span className="text-sm font-semibold">Precio base</span>
                            <p className="text-xs text-muted-foreground">
                                {uomName(productUomId) ? `${uomName(productUomId)} · toda cantidad` : "Toda cantidad"}
                            </p>
                        </TableCell>
                        <TableCell className="p-2 text-left">
                            <ToggleGroup type="single" variant="segmented" value={mode} onValueChange={changeMode} aria-label="Modo del precio base">
                                {([["FIXED", "Fijo"], ["OPEN", "Abierto"]] as const).map(([value, label]) => (
                                    <ToggleGroupItem key={value} value={value} className="h-control-xs px-3 text-xs">
                                        {label}
                                    </ToggleGroupItem>
                                ))}
                            </ToggleGroup>
                        </TableCell>
                        <TableCell className="p-2 text-right">
                            {isOpenPrice ? (
                                <span className="text-sm text-muted-foreground">Se pide en la venta</span>
                            ) : (
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <Input
                                            aria-label="Precio base bruto"
                                            aria-invalid={!!baseError}
                                            type="number"
                                            step="1"
                                            className="ml-auto h-control-sm w-36 text-right"
                                            value={gross ? String(gross) : ""}
                                            onBlur={baseField.onBlur}
                                            onChange={(e) => {
                                                const value = Math.round(Number(e.target.value) || 0)
                                                lastGross.current = value
                                                baseField.onChange({ ...baseId, mode: "FIXED", gross: value })
                                            }}
                                        />
                                    </TooltipTrigger>
                                    {gross > 0 && (
                                        <TooltipContent>
                                            Neto <MoneyDisplay amount={net} inline /> · IVA {rate}% <MoneyDisplay amount={gross - net} inline />
                                        </TooltipContent>
                                    )}
                                </Tooltip>
                            )}
                        </TableCell>
                        <TableCell className="p-2 text-center">Siempre</TableCell>
                        <TableCell className="p-2 text-center"><StatusBadge status="RULE_ACTIVE" /></TableCell>
                        <TableCell className="p-2" />
                    </TableRow>
                    {(baseError || sectionError) && (
                        <TableRow className="hover:bg-transparent">
                            <TableCell colSpan={PRICE_COLUMNS.length} className="px-3 pb-2 pt-0">
                                <p role="alert" className="text-sm font-medium text-destructive">{sectionError ?? baseError}</p>
                            </TableCell>
                        </TableRow>
                    )}
                    {prices && (prices.isLoading
                        ? <TableRow className="hover:bg-transparent"><TableCell colSpan={PRICE_COLUMNS.length} className="p-3 text-center text-sm text-muted-foreground">Cargando variantes…</TableCell></TableRow>
                        : <VariantPriceSection prices={prices} columns={PRICE_COLUMNS.length} disabled={disabled} />)}
                    {isOpenPrice ? (
                        <TableRow className="hover:bg-transparent">
                            <TableCell colSpan={PRICE_COLUMNS.length} className="p-4 text-center text-sm text-muted-foreground">
                                El precio se pide en la venta. Un precio abierto no admite reglas de precio.
                            </TableCell>
                        </TableRow>
                    ) : (
                        <>
                            {prices && (
                                <PriceGroupRow
                                    title="Reglas de precio"
                                    description="Cambian el precio según cantidad o fechas. Las usan las variantes con «Hereda» o «Recargo»; una de precio propio, solo si la regla la elige en «Solo estas»."
                                    columns={PRICE_COLUMNS.length}
                                />
                            )}
                            {fields.map((item, i) => {
                                const rule = adjustments[i] ?? item
                                const key = item._key
                                const isOpen = (rule.id === undefined) !== toggled.has(key) || !!adjustmentErrors?.[i]
                                const label = rule.name || `Regla ${i + 1}`
                                return (
                                    <Fragment key={key}>
                                        <TableRow className={cn("hover:bg-primary/5 transition-colors", !rule.active && "opacity-50")}>
                                            <TableCell className="p-2">
                                                <IconButton aria-label={`${isOpen ? "Contraer" : "Editar"} ${label}`} onClick={() => toggleExpanded(key)}>
                                                    {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                                                </IconButton>
                                            </TableCell>
                                            <TableCell className="p-2 text-left">
                                                {label}
                                                {scopeOf(rule) && <p className="text-xs text-muted-foreground">{scopeOf(rule)}</p>}
                                            </TableCell>
                                            <TableCell className="p-2 text-left">{conditionLabel(rule, uomName(rule.uom))}</TableCell>
                                            <TableCell className="p-2 text-right"><RuleValue rule={rule} /></TableCell>
                                            <TableCell className="p-2 text-center">{validityLabel(rule)}</TableCell>
                                            <TableCell className="p-2 text-center"><StatusBadge status={ruleStatus(rule, today)} /></TableCell>
                                            <TableCell className="p-2">
                                                <IconButton
                                                    aria-label={`${rule.active ? "Desactivar" : "Reactivar"} ${label}`}
                                                    title={rule.active ? "Desactivar" : "Reactivar"}
                                                    onClick={() => update(i, { ...rule, active: !rule.active })}
                                                >
                                                    {rule.active ? <Power className="h-4 w-4" /> : <RotateCcw className="h-4 w-4" />}
                                                </IconButton>
                                            </TableCell>
                                        </TableRow>
                                        {isOpen && (
                                            <TableRow className="hover:bg-transparent">
                                                <TableCell colSpan={PRICE_COLUMNS.length} className="bg-muted/30 p-4">
                                                    {prices && prices.variants.length > 0 && (
                                                        <RuleScopeSection control={control} index={i} variants={prices.variants} disabled={disabled} />
                                                    )}
                                                    <PricingRuleFieldsSection
                                                        control={control}
                                                        prefix={`pricing.adjustments.${i}`}
                                                        uoms={uoms}
                                                        uomCategoryId={uomCategoryId}
                                                    />
                                                </TableCell>
                                            </TableRow>
                                        )}
                                    </Fragment>
                                )
                            })}
                            {fields.length === 0 && (
                                <TableRow className="hover:bg-transparent">
                                    <TableCell colSpan={PRICE_COLUMNS.length} className="p-4 text-center text-sm text-muted-foreground">
                                        Sin reglas de precio: se vende al precio base.
                                    </TableCell>
                                </TableRow>
                            )}
                        </>
                    )}
                </TableBody>
            </FormLineItemsTable>

            {prices && <VariantPriceBar prices={prices} disabled={disabled} />}

            {!isOpenPrice && inherited.length > 0 && (
                <section className="space-y-2">
                    <h3 className="text-sm font-semibold">Heredadas</h3>
                    <ul className="divide-y divide-border border-y border-border">
                        {inherited.map((rule) => (
                            <li key={`${rule.scope}-${rule.id}`} className="flex items-center gap-4 px-3 py-2 text-sm text-muted-foreground">
                                <span className="w-24 shrink-0 text-xs uppercase tracking-wide">
                                    {rule.scope === "template" ? "Plantilla" : "Categoría"}
                                </span>
                                <span className="flex-1 text-foreground">{rule.name}</span>
                                <span>{conditionLabel(rule, uomName(rule.uom))}</span>
                                <RuleValue rule={rule} />
                                <span className="text-xs">solo lectura</span>
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            <ActionConfirmModal
                open={confirmOpen}
                onOpenChange={setConfirmOpen}
                onConfirm={deactivateAllAndOpen}
                title="Pasar a precio abierto"
                description="Un precio abierto no admite reglas de precio. Las reglas activas quedarán desactivadas (no se borran) al guardar el producto."
                confirmText="Desactivar reglas"
                cancelText="Cancelar"
                variant="warning"
            />
        </div>
    )
}

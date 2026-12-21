"use client"

/**
 * ProductionLinesTable (ADR-0230)
 *
 * The one table to add, edit and remove the lines of a fabrication: stock materials and
 * outsourced services, both on a work order and on the POS draft that precedes it.
 * The host owns the rows and persists them; the table owns only the row being edited.
 * A line has no confirm/cancel buttons: it is saved when focus leaves the row (or on Enter in the
 * quantity and price fields) and discarded on Escape, or when it is left incomplete.
 */

import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type ReactNode } from "react"
import { TableBody, TableCell, TableRow } from "@/components/ui/table"
import { DataCell, FormLineItemsTable, LabeledInput, LabeledSelect, QuantityDisplay, type FormLineItemColumn } from "@/components/shared"
import { ProductSelector } from "@/components/selectors/ProductSelector"
import { UoMSelector } from "@/components/selectors/UoMSelector"
import { AdvancedContactSelector } from "@/components/selectors/AdvancedContactSelector"
import { useVatRate } from "@/hooks/useVatRate"
import { grossFromNet } from "@/lib/vat"
import { formatCurrency } from "@/lib/money"
import { manufacturingModeOf } from "@/lib/manufacturing-mode"
import type { Product } from "@/types/entities"
import { productionApi, useProductionVariants, useUoMs } from "../../hooks"
import { PLANNING_EMPTY_COPY } from "./PlanningEmptyState"
import { useAllowedDteTypes } from "../../hooks/useProductionQueries"
import type { ProductMinimal } from "../../types"

export type ProductionLineKind = "material" | "outsourced"
export type LineDocumentType = "FACTURA" | "BOLETA"

/** What the user captures. Prices are net integers, as in a purchase order (ADR-0151). */
export interface ProductionLineValues {
    productId: string
    productName: string
    qty: string
    uomId: string
    uomName: string
    supplierId: string | null
    supplierName: string
    netPrice: string
    documentType: LineDocumentType
}

export interface ProductionLineRow extends ProductionLineValues {
    key: string
    canEdit: boolean
    canDelete: boolean
    /** Why the row is locked, or where it came from. */
    note?: ReactNode
    available?: ReactNode
    cost?: ReactNode
}

interface ProductionLinesTableProps {
    kind: ProductionLineKind
    rows: ProductionLineRow[]
    editable: boolean
    /** The finished product can't be its own component. */
    excludeProductId?: string | number | null
    /** Says what happens when the product is already part of the fabrication. */
    repeatedWarning?: (productId: string) => string | undefined
    /** Persisted rows also show stock availability and cost. */
    showStock?: boolean
    onSave: (values: ProductionLineValues, key: string | null) => Promise<void> | void
    onDelete: (key: string) => void
}

const emptyValues = (): ProductionLineValues => ({
    productId: "", productName: "", qty: "1", uomId: "", uomName: "",
    supplierId: null, supplierName: "", netPrice: "", documentType: "FACTURA",
})

const TWO_DECIMALS = /^\d+(\.\d{1,2})?$/

/** Focus moving into a selector's popup (rendered in a portal) is still the same row. */
const ROW_POPUP = '[data-radix-popper-content-wrapper], [role="listbox"], [role="dialog"], [cmdk-root]'
/** Lets a selector hand focus back to its trigger before deciding the row was left. */
const LEAVE_DELAY_MS = 150
const NUMBER_FIELDS = 'input[aria-label="Cantidad"], input[aria-label="Precio neto"]'

function validate(values: ProductionLineValues, outsourced: boolean) {
    return {
        product: values.productId ? undefined : "Elige un producto",
        qty: TWO_DECIMALS.test(values.qty) && Number(values.qty) > 0 ? undefined : "Mayor que cero, máximo 2 decimales",
        uom: values.uomId ? undefined : "Elige la unidad",
        supplier: !outsourced || values.supplierId ? undefined : "Elige el proveedor",
        price: !outsourced || (/^\d+$/.test(values.netPrice) && Number(values.netPrice) > 0) ? undefined : "Neto en pesos, sin decimales",
    }
}

export function ProductionLinesTable({
    kind, rows, editable, excludeProductId, repeatedWarning, showStock = false, onSave, onDelete,
}: ProductionLinesTableProps) {
    const outsourced = kind === "outsourced"
    const { multiplier: vat } = useVatRate()
    const { data: uoms = [] } = useUoMs()
    const { data: documentTypes = ["FACTURA", "BOLETA"] } = useAllowedDteTypes()

    const [draft, setDraft] = useState<{ key: string | null; values: ProductionLineValues } | null>(null)
    const [productObj, setProductObj] = useState<ProductMinimal | null>(null)
    const [submitted, setSubmitted] = useState(false)
    const { variants } = useProductionVariants(productObj?.has_variants ? productObj.id : undefined)

    const values = draft?.values
    const errors: Partial<ReturnType<typeof validate>> = values && submitted ? validate(values, outsourced) : {}
    const set = (patch: Partial<ProductionLineValues>) =>
        setDraft((current) => current && { ...current, values: { ...current.values, ...patch } })
    const uomName = (id: string) => uoms.find((u) => String(u.id) === id)?.name ?? ""

    const draftRef = useRef(draft)
    useEffect(() => { draftRef.current = draft })
    const persisting = useRef(false)

    const close = () => { setDraft(null); setProductObj(null); setSubmitted(false) }
    const add = () => { close(); setDraft({ key: null, values: emptyValues() }) }
    const edit = (row: ProductionLineRow) => {
        close()
        setDraft({ key: row.key, values: { ...row, qty: String(Number(row.qty)) } })
        // The unit selector needs the product to offer only the units it admits.
        void productionApi.getProduct(Number(row.productId)).then((p) => setProductObj(p as unknown as ProductMinimal))
    }
    /** Saves the row being edited. An incomplete row is discarded when `discardInvalid`, else it shows its errors. */
    const save = async (discardInvalid = false) => {
        const current = draftRef.current
        if (!current || persisting.current) return
        if (Object.values(validate(current.values, outsourced)).some(Boolean)) {
            if (discardInvalid) close()
            else setSubmitted(true)
            return
        }
        persisting.current = true
        try {
            await onSave({ ...current.values, uomName: uomName(current.values.uomId) || current.values.uomName }, current.key)
            close()
        } catch {
            // The host already reported it; the row stays open with what was typed.
        } finally {
            persisting.current = false
        }
    }

    const leaveRow = (event: FocusEvent<HTMLTableRowElement>) => {
        const row = event.currentTarget
        window.setTimeout(() => {
            const active = document.activeElement
            if (active && (row.contains(active) || active.closest(ROW_POPUP))) return
            void save(true)
        }, LEAVE_DELAY_MS)
    }

    const rowKeys = (event: KeyboardEvent<HTMLTableRowElement>) => {
        if (event.key === "Escape") { close(); return }
        const field = event.target
        // Enter saves from the quantity and price boxes; in a selector it picks an option instead.
        if (event.key === "Enter" && field instanceof HTMLInputElement && field.matches(NUMBER_FIELDS)) {
            event.preventDefault()
            void save()
        }
    }

    const netTotal = (qty: string, net: string) => Math.round((Number(qty) || 0) * (Number(net) || 0))
    const gross = (net: number) => formatCurrency(grossFromNet(net, vat))

    const columns: FormLineItemColumn[] = [
        { header: outsourced ? "Servicio" : "Componente", width: "w-[24%]", align: "left" },
        ...(outsourced ? [{ header: "Proveedor", width: "w-[18%]", align: "left" } as const] : []),
        { header: "Cantidad", align: "right" },
        { header: "Unidad", align: "left" },
        ...(outsourced
            ? [
                { header: "Neto unit.", align: "right" } as const,
                { header: "Documento", align: "left" } as const,
                { header: "Total bruto", align: "right" } as const,
            ]
            : showStock
                ? [{ header: "Disponible", align: "right" } as const, { header: "Costo total", align: "right" } as const]
                : []),
        { header: "", width: "w-[88px]" },
    ]

    const editorRow = values && (
        <TableRow key="editor" className="align-top" onBlur={leaveRow} onKeyDown={rowKeys}>
            <TableCell>
                <ProductSelector
                    value={values.productId || null}
                    // onSelect carries the whole selection; onChange (same stale value) only clears.
                    onChange={(id) => { if (!id) { setProductObj(null); set({ productId: "", productName: "", uomId: "" }) } }}
                    onSelect={(p: Product) => {
                        const uomId = p.uom ? String(typeof p.uom === "object" ? p.uom.id : p.uom) : values.uomId
                        setProductObj(p as ProductMinimal)
                        set({ productId: String(p.id), productName: p.name, uomId })
                    }}
                    disabled={draft.key !== null}
                    context="purchase"
                    shouldResolveVariants={false}
                    productTypes={outsourced ? ["SERVICE"] : ["STORABLE", "MANUFACTURABLE"]}
                    canBePurchased={outsourced || undefined}
                    customFilter={outsourced ? undefined : (p: Product) => {
                        if (excludeProductId && String(p.id) === String(excludeProductId)) return false
                        if (p.product_type !== "STORABLE" && p.product_type !== "MANUFACTURABLE") return false
                        // A manufactured component must be a stocked Advanced product (Express never stocks).
                        const mode = manufacturingModeOf(p)
                        return mode === null || (mode === "ADVANCED" && Boolean(p.track_inventory))
                    }}
                />
                {productObj?.has_variants && draft.key === null && (
                    <LabeledSelect
                        label="Variante"
                        value={values.productId}
                        onChange={(id) => {
                            const variant = variants.find((v) => String(v.id) === id)
                            set({ productId: id, productName: variant?.variant_display_name ?? variant?.name ?? values.productName })
                        }}
                        options={variants.map((v) => ({ value: String(v.id), label: v.variant_display_name ?? v.name }))}
                    />
                )}
                {errors.product && <p className="mt-1 text-xs text-destructive">{errors.product}</p>}
                {draft.key === null && values.productId && repeatedWarning?.(values.productId) && (
                    <p className="mt-1 text-xs text-warning-text">{repeatedWarning(values.productId)}</p>
                )}
            </TableCell>
            {outsourced && (
                <TableCell>
                    <AdvancedContactSelector
                        value={values.supplierId}
                        onChange={(id) => set({ supplierId: id, ...(id ? {} : { supplierName: "" }) })}
                        onSelectContact={(c) => set({ supplierId: String(c.id), supplierName: c.name })}
                        contactType="SUPPLIER"
                    />
                    {errors.supplier && <p className="mt-1 text-xs text-destructive">{errors.supplier}</p>}
                </TableCell>
            )}
            <TableCell>
                <LabeledInput
                    aria-label="Cantidad"
                    containerClassName="min-w-24"
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={values.qty}
                    error={errors.qty}
                    onChange={(e) => set({ qty: e.target.value })}
                />
            </TableCell>
            <TableCell>
                <UoMSelector
                    product={productObj as unknown as Parameters<typeof UoMSelector>[0]["product"]}
                    context="bom"
                    value={values.uomId}
                    onChange={(id) => set({ uomId: id })}
                    uoms={uoms}
                    variant="inline"
                    className="w-full border border-input"
                />
                {errors.uom && <p className="mt-1 text-xs text-destructive">{errors.uom}</p>}
            </TableCell>
            {outsourced && (
                <>
                    <TableCell>
                        <LabeledInput
                            aria-label="Precio neto"
                            type="number"
                            min="1"
                            step="1"
                            value={values.netPrice}
                            error={errors.price}
                            hint={Number(values.netPrice) > 0 ? `Bruto: ${gross(Number(values.netPrice))}` : undefined}
                            onChange={(e) => set({ netPrice: e.target.value })}
                        />
                    </TableCell>
                    <TableCell>
                        <LabeledSelect
                            value={values.documentType}
                            onChange={(v) => set({ documentType: v as LineDocumentType })}
                            options={documentTypes.map((t: string) => ({ value: t, label: t }))}
                        />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{gross(netTotal(values.qty, values.netPrice))}</TableCell>
                </>
            )}
            {!outsourced && showStock && <><TableCell /><TableCell /></>}
            <TableCell />
        </TableRow>
    )

    return (
        <FormLineItemsTable
            columns={columns}
            onAdd={add}
            addButtonText={outsourced ? "Agregar servicio tercerizado" : "Agregar material de stock"}
            hideAddButton={!editable}
            disabledAdd={draft !== null}
        >
            <TableBody>
                {rows.map((row) => draft?.key === row.key ? editorRow : (
                    <TableRow key={row.key}>
                        <TableCell>
                            <span className="font-medium">{row.productName}</span>
                            {row.note && <div className="text-xs text-muted-foreground">{row.note}</div>}
                        </TableCell>
                        {outsourced && <TableCell>{row.supplierName}</TableCell>}
                        <TableCell className="text-right"><QuantityDisplay value={Number(row.qty)} decimals={2} /></TableCell>
                        <TableCell>{row.uomName}</TableCell>
                        {outsourced && (
                            <>
                                <TableCell className="text-right tabular-nums">
                                    {formatCurrency(Number(row.netPrice))}
                                    <div className="text-xs text-muted-foreground">{gross(Number(row.netPrice))} bruto</div>
                                </TableCell>
                                <TableCell>{row.documentType}</TableCell>
                                <TableCell className="text-right tabular-nums">{gross(netTotal(row.qty, row.netPrice))}</TableCell>
                            </>
                        )}
                        {!outsourced && showStock && (
                            <>
                                <TableCell className="text-right">{row.available}</TableCell>
                                <TableCell className="text-right">{row.cost}</TableCell>
                            </>
                        )}
                        <TableCell>
                            <DataCell.ActionGroup>
                                {editable && row.canEdit && (
                                    <DataCell.Action action="edit" title="Editar" aria-label={`Editar ${row.productName}`} onClick={() => edit(row)} />
                                )}
                                {editable && row.canDelete && (
                                    <DataCell.Action action="delete" title="Eliminar" aria-label={`Eliminar ${row.productName}`} onClick={() => onDelete(row.key)} />
                                )}
                            </DataCell.ActionGroup>
                        </TableCell>
                    </TableRow>
                ))}
                {draft?.key === null && editorRow}
                {rows.length === 0 && !draft && (
                    <TableRow>
                        <TableCell colSpan={columns.length} className="py-6 text-center text-xs text-muted-foreground">
                            {PLANNING_EMPTY_COPY[outsourced ? "outsourcing" : "materials"].title}
                        </TableCell>
                    </TableRow>
                )}
            </TableBody>
        </FormLineItemsTable>
    )
}


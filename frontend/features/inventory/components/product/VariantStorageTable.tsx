"use client"

import { useRef, useState, type KeyboardEvent } from "react"
import { useController, useFormState, type Control } from "react-hook-form"
import { Boxes, ChevronDown, ChevronRight, ScanBarcode } from "lucide-react"
import { toast } from "sonner"
import { EditableCollection, type EditableErrors } from "@/components/entity-view"
import { DataCell, FormStack, Section, SkeletonShell } from "@/components/shared"
import { VariantStorageDetail } from "./VariantStorageDetail"
import { useVariants } from "@/hooks/useVariants"
import { showApiError } from "@/lib/errors"
import type { Product, ProductBarcode } from "@/types/entities"
import { variantStorageEditable } from "../../entity-view/variantStorage.editable"
import type { VariantStorageRow } from "../../entity-view/variantStorage.entity"
import { useProductByCode } from "../../hooks/useProductByCode"
import { VARIANT_PLACEHOLDERS } from "../../utils/variantPlaceholders"
import { normalizeCode, sameBarcodes, withBarcode } from "../../utils/variantBarcodes"
import type { ProductFormValues, VariantEdits } from "./schema"
import { patchVariantEdit, variantKey } from "./variantPricing"

interface VariantStorageTableProps {
    control: Control<ProductFormValues>
    templateId: number
    disabled?: boolean
}

/**
 * Existencias y códigos de las variantes en la ficha de su plantilla (#851): una fila por variante, con
 * su bodega y proveedor al extenderla. Se guardan con la plantilla. El lector termina en Enter: aquí pasa
 * a la siguiente variante sin código en vez de enviar el formulario.
 */
export function VariantStorageTable({ control, templateId, disabled }: VariantStorageTableProps) {
    const { variants: listed, isLoading } = useVariants({ productId: templateId })
    const variants = isLoading ? VARIANT_PLACEHOLDERS : listed as Product[]
    const { field } = useController({ control, name: "variant_edits" })
    // `useController` no se entera de los errores anidados (`variant_edits.v12.barcodes`).
    const { errors: formErrors } = useFormState({ control, name: "variant_edits" })
    const edits: VariantEdits = field.value ?? {}
    const findByCode = useProductByCode()
    const tableRef = useRef<HTMLDivElement>(null)
    /** Códigos escaneados que ya son de otro producto: `{ [código]: dueño }`. */
    const [taken, setTaken] = useState<Record<string, string>>({})
    const [open, setOpen] = useState<ReadonlySet<string>>(new Set())

    const savedOf = (v: Product): ProductBarcode[] => v.barcodes ?? []
    const barcodesOf = (v: Product) => edits[variantKey(v.id)]?.barcodes ?? savedOf(v)
    const idOf = (value: Product["receiving_warehouse"]) => (typeof value === "object" && value !== null ? value.id : value ?? null)
    const warehouseOf = (v: Product) => (edits[variantKey(v.id)]?.receiving_warehouse !== undefined ? edits[variantKey(v.id)].receiving_warehouse ?? null : idOf(v.receiving_warehouse))
    const supplierOf = (v: Product) => (edits[variantKey(v.id)]?.preferred_supplier !== undefined ? edits[variantKey(v.id)].preferred_supplier ?? null : idOf(v.preferred_supplier))
    const rows: VariantStorageRow[] = variants.map((v) => ({ key: String(v.id), variant: v, codes: barcodesOf(v).map((b) => b.code) }))
    const missing = rows.filter((r) => r.codes.every((c) => c.trim() === "")).length
    const onHand = variants.reduce((sum, v) => sum + (v.current_stock ?? 0), 0)
    const available = variants.reduce((sum, v) => sum + (v.current_stock ?? 0) - (v.qty_reserved ?? 0), 0)

    const setBarcodes = (variant: Product, next: ProductBarcode[]) =>
        field.onChange(patchVariantEdit(edits, variant.id, { barcodes: sameBarcodes(next, savedOf(variant)) ? undefined : next }))
    /** Una bodega o proveedor que vuelve al valor guardado deja de estar editado. */
    const setReference = (variant: Product, name: "receiving_warehouse" | "preferred_supplier", id: number | null) => {
        const saved = idOf(variant[name])
        field.onChange(patchVariantEdit(edits, variant.id, { [name]: id === saved ? undefined : id }))
    }

    /** Errores de cada código: repetido en la tabla, ya de otro producto o rechazado por el servidor. */
    const codeErrors: Record<string, Record<number, string>> = {}
    const seen = new Map<string, Product>()
    const fieldErrors = formErrors.variant_edits as Record<string, { barcodes?: { message?: string } & Array<{ code?: { message?: string } } | undefined>; receiving_warehouse?: { message?: string }; preferred_supplier?: { message?: string } }> | undefined
    for (const v of variants) {
        const errors = fieldErrors?.[variantKey(v.id)]?.barcodes
        barcodesOf(v).forEach((barcode, index) => {
            const code = normalizeCode(barcode.code)
            const owner = taken[code]
            const first = code ? seen.get(code) : undefined
            if (code && !first) seen.set(code, v)
            // El servidor rechaza la lista de la variante citando el código entre comillas.
            const fromServer = errors?.message && ((barcode.code && errors.message.includes(`«${barcode.code.trim()}»`)) || index === 0) ? errors.message : undefined
            const message = (first && `Repetido: ya está en ${first.name}`) || (owner && `Ya es de ${owner}`) || errors?.[index]?.code?.message || fromServer
            if (message) codeErrors[String(v.id)] = { ...codeErrors[String(v.id)], [index]: message }
        })
    }
    const tableErrors: EditableErrors = {}
    for (const [key, byIndex] of Object.entries(codeErrors)) if (byIndex[0]) tableErrors[key] = { code: byIndex[0] }
    // Un error en otro código, la bodega o el proveedor se ve al extender la fila.
    const needsDetail = (v: Product) => Object.keys(codeErrors[String(v.id)] ?? {}).some((i) => Number(i) > 0)
        || !!fieldErrors?.[variantKey(v.id)]?.receiving_warehouse || !!fieldErrors?.[variantKey(v.id)]?.preferred_supplier
    const opened: ReadonlySet<string> = new Set([...open, ...variants.filter(needsDetail).map((v) => String(v.id))])

    /** Siguiente celda vacía después de `from`; si no quedan más abajo, la primera. */
    const focusNextEmpty = (from?: HTMLInputElement) => {
        const inputs = [...(tableRef.current?.querySelectorAll<HTMLInputElement>('tr[data-row-key] input[type="text"]') ?? [])]
        const start = from ? inputs.indexOf(from) + 1 : 0
        const next = [...inputs.slice(start), ...inputs.slice(0, start)].find((input) => input !== from && input.value.trim() === "")
        if (next) next.focus()
        // Sin foco, un escaneo de más no se suma al último código.
        else from?.blur()
    }

    const checkOwner = async (code: string) => {
        try {
            const owner = await findByCode(code)
            // Entre las variantes de esta ficha manda la tabla: el código puede estar pasando de una a otra.
            if (!owner || variants.some((v) => v.id === owner.id)) return
            setTaken((current) => ({ ...current, [normalizeCode(code)]: owner.name }))
            toast.error(`El código «${code}» ya es de ${owner.name}`)
        } catch (error) {
            showApiError(error, "No se pudo comprobar el código")
        }
    }

    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        const input = event.target
        if (event.key !== "Enter" || !(input instanceof HTMLInputElement) || !input.closest("tr[data-row-key]")) return
        event.preventDefault()
        const code = input.value.trim()
        if (!code) return
        void checkOwner(code)
        focusNextEmpty(input)
    }

    const toggle = (key: string) => setOpen((current) => {
        const next = new Set(current)
        if (next.has(key)) next.delete(key)
        else next.add(key)
        return next
    })

    return (
        <SkeletonShell isLoading={isLoading} ariaLabel="Cargando existencias y códigos de las variantes">
            <FormStack>
                <Section.Header
                    title="Existencias y códigos"
                    icon={Boxes}
                    count={missing > 0 ? `${missing} sin código` : undefined}
                    description={variants.length > 0 ? `Total del producto: ${onHand} a mano, ${available} disponibles. Con el lector, cada escaneo pasa a la siguiente variante sin código.` : undefined}
                    actions={missing > 0 ? (
                        <Section.Action text="Escanear las que faltan" icon={ScanBarcode} variant="outline" onClick={() => focusNextEmpty()} disabled={disabled} />
                    ) : undefined}
                />
                <div ref={tableRef} onKeyDown={onKeyDown}>
                    <EditableCollection
                        definition={variantStorageEditable}
                        rows={rows}
                        value={rows.map((r) => ({ key: r.key, values: {}, textValues: { code: r.codes.find((c) => c.trim() !== "") ?? r.codes[0] ?? "" } }))}
                        onChange={(next) => {
                            const i = next.findIndex((row, index) => row.textValues?.code !== (rows[index].codes.find((c) => c.trim() !== "") ?? rows[index].codes[0] ?? ""))
                            if (i >= 0) setBarcodes(rows[i].variant, withBarcode(barcodesOf(rows[i].variant), 0, next[i].textValues?.code ?? ""))
                        }}
                        errors={tableErrors}
                        label="Existencias y códigos de cada variante"
                        disabled={disabled}
                        emptyText="Este producto aún no tiene variantes activas."
                        rowActions={(r) => (
                            <DataCell.Action
                                icon={opened.has(r.key) ? ChevronDown : ChevronRight}
                                title={`Códigos, bodega y proveedor de ${r.variant.variant_display_name || r.variant.name}`}
                                onClick={() => toggle(r.key)}
                            />
                        )}
                        detail={{
                            open: opened,
                            render: (r) => (
                                <VariantStorageDetail
                                    name={r.variant.variant_display_name || r.variant.name}
                                    codes={barcodesOf(r.variant).map((b) => b.code)}
                                    codeErrors={codeErrors[r.key] ?? {}}
                                    warehouse={warehouseOf(r.variant)}
                                    supplier={supplierOf(r.variant)}
                                    disabled={disabled}
                                    onCode={(index, code) => setBarcodes(r.variant, withBarcode(barcodesOf(r.variant), index, code))}
                                    onAddCode={() => setBarcodes(r.variant, [...barcodesOf(r.variant), { code: "", description: "" }])}
                                    onWarehouse={(id) => setReference(r.variant, "receiving_warehouse", id)}
                                    onSupplier={(id) => setReference(r.variant, "preferred_supplier", id)}
                                />
                            ),
                        }}
                    />
                </div>
            </FormStack>
        </SkeletonShell>
    )
}

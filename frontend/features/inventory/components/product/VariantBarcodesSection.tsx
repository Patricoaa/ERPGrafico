"use client"

import { useRef, useState, type KeyboardEvent } from "react"
import { useController, useFormState, type Control } from "react-hook-form"
import { Barcode, Plus, ScanBarcode, X } from "lucide-react"
import { toast } from "sonner"
import { EditableCollection, type EditableErrors } from "@/components/entity-view"
import { DataCell, FormStack, Section, SkeletonShell } from "@/components/shared"
import { useVariants } from "@/hooks/useVariants"
import { showApiError } from "@/lib/errors"
import type { Product, ProductBarcode } from "@/types/entities"
import { variantBarcodeEditable } from "../../entity-view/variantBarcode.editable"
import { useProductByCode } from "../../hooks/useProductByCode"
import { barcodeRows, filledBarcodes, normalizeCode, repeatedCodes, sameBarcodes, withBarcode } from "../../utils/variantBarcodes"
import type { ProductFormValues, VariantEdits } from "./schema"
import { patchVariantEdit, variantKey } from "./variantPricing"

interface VariantBarcodesSectionProps {
    control: Control<ProductFormValues>
    templateId: number
    disabled?: boolean
}

/**
 * Códigos de barras de las variantes en la ficha de su plantilla (#851). Se guardan con ella. El lector
 * termina en Enter: aquí pasa a la siguiente variante sin código en vez de enviar el formulario.
 */
export function VariantBarcodesSection({ control, templateId, disabled }: VariantBarcodesSectionProps) {
    const { variants: listed, isLoading } = useVariants({ productId: templateId })
    const variants = listed as Product[]
    const { field } = useController({ control, name: "variant_edits" })
    // `useController` no se entera de los errores anidados (`variant_edits.v12.barcodes`).
    const { errors: formErrors } = useFormState({ control, name: "variant_edits" })
    const edits: VariantEdits = field.value ?? {}
    const findByCode = useProductByCode()
    const tableRef = useRef<HTMLDivElement>(null)
    /** Códigos escaneados que ya son de otro producto: `{ [código]: dueño }`. */
    const [taken, setTaken] = useState<Record<string, string>>({})

    const savedOf = (v: Product): ProductBarcode[] => v.barcodes ?? []
    const barcodesOf = (v: Product) => edits[variantKey(v.id)]?.barcodes ?? savedOf(v)
    const rows = barcodeRows(variants, barcodesOf)
    const missing = variants.filter((v) => filledBarcodes(barcodesOf(v)).length === 0).length

    const setBarcodes = (variant: Product, next: ProductBarcode[]) =>
        field.onChange(patchVariantEdit(edits, variant.id, { barcodes: sameBarcodes(next, savedOf(variant)) ? undefined : next }))

    const repeated = repeatedCodes(rows)
    const errors: EditableErrors = {}
    const fieldErrors = formErrors.variant_edits as Record<string, { barcodes?: { message?: string } & Array<{ code?: { message?: string } } | undefined> }> | undefined
    for (const row of rows) {
        const owner = taken[normalizeCode(row.code)]
        const error = fieldErrors?.[variantKey(row.variant.id)]?.barcodes
        // El servidor rechaza la lista de la variante citando el código entre comillas.
        const fromServer = error?.message && (row.code && error.message.includes(`«${row.code.trim()}»`) || row.index === 0) ? error.message : undefined
        const message = repeated[row.key] ?? (owner && `Ya es de ${owner}`) ?? error?.[row.index]?.code?.message ?? fromServer
        if (message) errors[row.key] = { code: message }
    }

    /** Siguiente celda vacía después de `from`; si no quedan más abajo, la primera. */
    const focusNextEmpty = (from?: HTMLInputElement) => {
        const inputs = [...(tableRef.current?.querySelectorAll<HTMLInputElement>('input[type="text"]') ?? [])]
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
        if (event.key !== "Enter" || !(input instanceof HTMLInputElement)) return
        event.preventDefault()
        const code = input.value.trim()
        if (!code) return
        void checkOwner(code)
        focusNextEmpty(input)
    }

    if (isLoading) return <SkeletonShell isLoading ariaLabel="Cargando códigos de las variantes" />

    return (
        <FormStack>
            <Section.Header
                title="Códigos de cada variante"
                icon={Barcode}
                count={missing > 0 ? `${missing} sin código` : undefined}
                description="Con el lector, cada escaneo pasa a la siguiente variante sin código."
                actions={missing > 0 ? (
                    <Section.Action text="Escanear las que faltan" icon={ScanBarcode} variant="outline" onClick={() => focusNextEmpty()} disabled={disabled} />
                ) : undefined}
            />
            <div ref={tableRef} onKeyDown={onKeyDown}>
                <EditableCollection
                    definition={variantBarcodeEditable}
                    rows={rows}
                    value={rows.map((r) => ({ key: r.key, values: {}, textValues: { code: r.code } }))}
                    onChange={(next) => {
                        const i = next.findIndex((row, index) => row.textValues?.code !== rows[index].code)
                        if (i >= 0) setBarcodes(rows[i].variant, withBarcode(barcodesOf(rows[i].variant), rows[i].index, next[i].textValues?.code ?? ""))
                    }}
                    errors={errors}
                    label="Códigos de barras de cada variante"
                    disabled={disabled}
                    emptyText="Este producto aún no tiene variantes activas."
                    rowActions={(r) => (
                        <DataCell.ActionGroup>
                            {r.index === 0 && r.code.trim() !== "" && (
                                <DataCell.Action icon={Plus} title={`Agregar otro código a ${r.variant.name}`} disabled={disabled}
                                    onClick={() => setBarcodes(r.variant, [...barcodesOf(r.variant), { code: "", description: "" }])} />
                            )}
                            {(r.code !== "" || r.index > 0) && (
                                <DataCell.Action icon={X} title={`Quitar el código ${r.index + 1} de ${r.variant.name}`} disabled={disabled}
                                    onClick={() => setBarcodes(r.variant, withBarcode(barcodesOf(r.variant), r.index, null))} />
                            )}
                        </DataCell.ActionGroup>
                    )}
                />
            </div>
        </FormStack>
    )
}

"use client"

import { showApiError } from "@/lib/errors"
import { Fragment, useId, useState, useEffect, useMemo } from "react"
import { useInitializeDrawerForm } from "@/hooks/useInitializeDrawerForm"
import { useForm, useFieldArray, type Resolver, type Control } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import {
    Form, FormField
} from "@/components/ui/form"

import { TableBody, TableCell, TableRow } from "@/components/ui/table"
import { Trash2, Workflow, Box, CheckCircle2, Truck, Package } from "lucide-react"
import { EntityDrawer } from "@/features/_shared"
import { DocumentPreviewModal, useDocumentOutput } from "@/features/documents"
import { ProductSelector } from "@/components/selectors/ProductSelector"
import { AdvancedContactSelector } from "@/components/selectors/AdvancedContactSelector"
import { UoMSelector } from "@/components/selectors/UoMSelector"
import { BOMLineSubstitutesSection } from "./BOMLineSubstitutesSection"
import { cn } from "@/lib/utils"
import { getDomainConceptTitle, getDomainConceptLabel, getDomainConceptCode, getDomainConceptMessage } from "@/lib/entity-registry"
import { toast } from "sonner"
import { productionApi, useAllowedDteTypes, useInvalidateBomDetail } from "../hooks"
import { useUoMs, useProductionVariants } from "../hooks"
import type { BOM, BOMLine, ProductMinimal, UoM } from "../types"
import type { Product } from "@/types/entities"
import { DataCell, FormLineItemsTable, IconButton, LabeledContainer, LabeledInput, LabeledSelect, LabeledSwitch, SkeletonShell, Banner, fadeInClass, FormGrid, FormStack, Section } from "@/components/shared"
import { useVatRate } from "@/hooks/useVatRate"
import { grossFromNet, netFromGross } from "@/lib/vat"
import { formatQuantity } from "@/lib/money"

const tableInputClass = "h-9 w-full bg-card border border-border/80 rounded-sm px-2 text-sm font-normal text-foreground placeholder:text-muted-foreground/60 focus:border-primary/40 focus:outline-none transition-all disabled:opacity-50"

function MaterialSelector(props: React.ComponentProps<typeof ProductSelector>) {
    return <ProductSelector productTypes={['STORABLE']} shouldResolveVariants={false} context="purchase" creatable {...props} />
}

function ServiceSelector(props: React.ComponentProps<typeof ProductSelector>) {
    return <ProductSelector productTypes={['SERVICE']} canBePurchased shouldResolveVariants={false} context="purchase" creatable {...props} />
}

// Schema for material lines (stock components)
const materialLineSchema = z.object({
    component: z.string().min(1, "Componente requerido"),
    component_code: z.string().optional(),
    component_name: z.string().optional(),
    component_cost: z.number().optional(),
    quantity: z.coerce.number().min(1, "Cantidad debe ser mayor a 0"),
    uom: z.string().min(1, "Unidad requerida"),
    uom_name: z.string().optional(),
    component_uom_category: z.number().optional(),
    base_cost: z.number().optional(),
    base_uom: z.string().optional(),
    notes: z.string().optional(),
    // Equivalent materials in priority order (ADR-0237); the factor multiplies the line quantity.
    substitutes: z.array(z.object({
        component: z.string().min(1, "Equivalente requerido"),
        component_name: z.string().optional(),
        component_code: z.string().optional(),
        quantity_factor: z.coerce.number().gt(0, "El factor debe ser mayor a 0"),
    })).default([]),
})

// Schema for outsourced service lines
const serviceLineSchema = z.object({
    component: z.string().min(1, "Servicio requerido"),
    component_name: z.string().optional(),
    quantity: z.coerce.number().min(1, "Cantidad debe ser mayor a 0"),
    uom: z.string().optional(),
    uom_name: z.string().optional(),
    supplier: z.string().min(1, "Proveedor requerido"),
    supplier_name: z.string().optional(),
    gross_price: z.coerce.number().min(1, "Monto bruto requerido"),
    document_type: z.string().default("FACTURA"),
    notes: z.string().optional()
})

const bomSchema = z.object({
    name: z.string().min(1, "El nombre es requerido"),
    active: z.boolean().default(true),
    yield_quantity: z.coerce.number().min(0.0001, "El rendimiento debe ser mayor a 0").default(1),
    yield_uom: z.string().min(1, "La unidad de rendimiento es requerida"),
    estimated_prepress_min: z.coerce.number().int().min(0).default(0),
    estimated_press_min: z.coerce.number().int().min(0).default(0),
    estimated_postpress_min: z.coerce.number().int().min(0).default(0),
    lines: z.array(materialLineSchema).min(0),
    service_lines: z.array(serviceLineSchema).min(0)
}).refine(data => data.lines.length > 0 || data.service_lines.length > 0, {
    message: "Debe agregar al menos un componente o servicio tercerizado",
    path: ["lines"]
})

type BOMFormValues = z.infer<typeof bomSchema>

interface BOMDrawerProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    product?: ProductMinimal
    bomToEdit?: BOM
    onSuccess: () => void
}

export function BOMDrawer({
    open,
    onOpenChange,
    product: initialProduct,
    bomToEdit,
    onSuccess,
}: BOMDrawerProps) {
    const { multiplier: vatMultiplier } = useVatRate()
    const [, setLoading] = useState(false)

    const invalidateBomDetail = useInvalidateBomDetail()
    // Unique per instance: several BOM drawers can be open (record tabs, product tab).
    const formId = useId()

    const [selectedProduct, setSelectedProduct] = useState<ProductMinimal | null>(initialProduct || null)
    const [selectedVariant, setSelectedVariant] = useState<ProductMinimal | null>(null)
    const [lineVariantsCache, setLineVariantsCache] = useState<Record<string, ProductMinimal[]>>({})

    const fetchLineVariants = async (productId: string | number) => {
        if (!productId) return
        try {
            const vars = await productionApi.getProductVariants(productId)
            setLineVariantsCache(prev => ({ ...prev, [productId]: vars as unknown as ProductMinimal[] }))
        } catch (error) {
            console.error("Error fetching line variants:", error)
        }
    }

    const getEffectiveCost = (baseCost: number, productUomId: string | number, targetUomId: string | number) => {
        const productUom = uoms.find((u: UoM) => u.id.toString() === productUomId.toString())
        const targetUom = uoms.find((u: UoM) => u.id.toString() === targetUomId.toString())

        if (!productUom || !targetUom) return baseCost

        const baseRatio = Number(productUom.ratio) || 1
        const targetRatio = Number(targetUom.ratio) || 1

        // cost_price is per productUom
        return (baseCost / baseRatio) * targetRatio
    }

    useEffect(() => {
        setSelectedProduct(initialProduct ?? null)
        setSelectedVariant(null)
    }, [initialProduct])

    const { data: uoms = [], isLoading: isUoMsLoading } = useUoMs()

    const { data: allowedDteTypes = ["FACTURA", "BOLETA"], isLoading: isAllowedDteTypesLoading } = useAllowedDteTypes()

    const { variants = [], isVariantsLoading: loadingVariants } = useProductionVariants(
        selectedProduct?.has_variants ? selectedProduct.id : undefined
    )

    const isFetchingInitialData = open && (isUoMsLoading || isAllowedDteTypesLoading || loadingVariants)

    useEffect(() => {
        if (variants.length > 0 && bomToEdit?.product) {
            const activeVariant = variants.find((v: ProductMinimal) => v.id.toString() === bomToEdit.product?.toString())
            if (activeVariant) {
                setSelectedVariant(activeVariant)
            }
        } else if (!bomToEdit) {
            setSelectedVariant(null)
        }
    }, [variants, bomToEdit])

    const form = useForm<BOMFormValues>({
        resolver: zodResolver(bomSchema) as unknown as Resolver<BOMFormValues>,
        defaultValues: {
            name: "",
            active: true,
            yield_quantity: 1,
            yield_uom: "",
            lines: [],
            service_lines: []
        }
    })

    const { fields: materialFields, append: appendMaterial, remove: removeMaterial } = useFieldArray({
        control: form.control,
        name: "lines"
    })

    const { fields: serviceFields, append: appendService, remove: removeService } = useFieldArray({
        control: form.control,
        name: "service_lines"
    })

    useInitializeDrawerForm({
        form,
        open,
        initialData: bomToEdit,
        defaultValues: () => ({
            name: `Nueva ${getDomainConceptTitle('ldm')}`,
            active: true,
            yield_quantity: 1,
            yield_uom: "",
            estimated_prepress_min: 0,
            estimated_press_min: 0,
            estimated_postpress_min: 0,
            lines: [],
            service_lines: []
        }),
        mapData: (data) => {
            const allLines: BOMLine[] = data.lines || []
            const stockLines = allLines.filter((l: BOMLine) => !l.is_outsourced)
            const outsourcedLines = allLines.filter((l: BOMLine) => l.is_outsourced)

            return {
                name: data.name,
                active: data.active,
                yield_quantity: data.yield_quantity || 1,
                yield_uom: data.yield_uom?.toString() || "",
                estimated_prepress_min: data.estimated_prepress_min ?? 0,
                estimated_press_min: data.estimated_press_min ?? 0,
                estimated_postpress_min: data.estimated_postpress_min ?? 0,
                lines: stockLines.map((l: BOMLine) => ({
                    component: l.component.toString(),
                    component_code: l.component_code,
                    component_name: l.component_name,
                    component_cost: l.component_cost || 0,
                    base_cost: Number(l.component_cost) || 0,
                    base_uom: l.component_uom?.toString() || l.uom?.toString() || "",
                    quantity: l.quantity,
                    uom: l.uom?.toString() || "",
                    uom_name: l.uom_name || "",
                    component_uom_category: l.uom_category,
                    notes: l.notes || "",
                    substitutes: [...(l.substitutes ?? [])]
                        .sort((a, b) => a.priority - b.priority)
                        .map(s => ({
                            component: s.component.toString(),
                            component_name: s.component_name,
                            component_code: s.component_code,
                            quantity_factor: Number(s.quantity_factor),
                        })),
                })),
                service_lines: outsourcedLines.map((l: BOMLine) => ({
                    component: l.component.toString(),
                    component_name: l.component_name,
                    quantity: l.quantity,
                    uom: l.uom?.toString() || "",
                    uom_name: l.uom_name || "",
                    supplier: l.supplier?.toString() || "",
                    supplier_name: l.supplier_name || "",
                    gross_price: l.unit_price ? grossFromNet(parseFloat(l.unit_price), vatMultiplier) : 0,
                    document_type: l.document_type || "FACTURA",
                    notes: l.notes || ""
                }))
            }
        }
    })

    const onSubmit = async (data: BOMFormValues) => {
        if (!selectedProduct) {
            toast.error("Debe seleccionar un producto")
            return
        }

        setLoading(true)
        try {
            const targetProductId = selectedVariant?.id || selectedProduct.id || selectedProduct

            // Merge material lines and service lines into a single array for the backend
            const materialPayloadLines = data.lines.map(l => ({
                component: parseInt(l.component),
                quantity: l.quantity,
                uom: l.uom ? parseInt(l.uom) : null,
                is_outsourced: false,
                notes: l.notes,
                substitutes: l.substitutes.map((s, i) => ({
                    component: parseInt(s.component),
                    priority: i + 1,
                    quantity_factor: s.quantity_factor,
                })),
            }))

            const servicePayloadLines = data.service_lines.map(l => ({
                component: parseInt(l.component),
                quantity: l.quantity,
                uom: l.uom ? parseInt(l.uom) : null,
                is_outsourced: true,
                supplier: parseInt(l.supplier),
                unit_price: netFromGross(l.gross_price, vatMultiplier),
                document_type: l.document_type,
                notes: l.notes
            }))

            const payload = {
                product: targetProductId,
                name: data.name,
                active: data.active,
                yield_quantity: data.yield_quantity,
                yield_uom: data.yield_uom ? parseInt(data.yield_uom) : null,
                estimated_prepress_min: data.estimated_prepress_min,
                estimated_press_min: data.estimated_press_min,
                estimated_postpress_min: data.estimated_postpress_min,
                lines: [...materialPayloadLines, ...servicePayloadLines]
            }

            if (bomToEdit && bomToEdit.id) {
                await productionApi.updateBom(bomToEdit.id, payload)
                toast.success(getDomainConceptMessage('ldm', 'updated'))
            } else {
                await productionApi.createBom(payload)
                toast.success(getDomainConceptMessage('ldm', 'created'))
            }
            if (bomToEdit?.id) invalidateBomDetail(bomToEdit.id)
            if (onSuccess) onSuccess()
            // Cerrar dentro del envío: un cierre diferido llega con el formulario aún "sucio" y la guarda
            // de cambios sin guardar lo bloquearía (useDirtyGuard).
            onOpenChange(false)
        } catch (error: unknown) {
            console.error("Error saving BOM:", error)
            showApiError(error, `Error al guardar ${getDomainConceptTitle('ldm')}: `)
        } finally {
            setLoading(false)
        }
    }

    // Costo por unidad de la línea: el costo base viene en la unidad base del componente.
    const lineUnitCost = (line: z.infer<typeof materialLineSchema>) => line.base_uom && line.uom
        ? getEffectiveCost(Number(line.base_cost) || 0, line.base_uom, line.uom)
        : Number(line.component_cost) || 0
    const watchedLines = form.watch("lines") || []
    const watchedServices = form.watch("service_lines") || []
    // A component may appear once in the whole BOM, as primary or equivalent (ADR-0237).
    const usedComponentIds = watchedLines.flatMap(l => [l.component, ...(l.substitutes ?? []).map(s => s.component)]).filter(Boolean)
    const yieldQuantity = Number(form.watch("yield_quantity")) || 0
    const yieldUomName = uoms.find((u: UoM) => String(u.id) === String(form.watch("yield_uom")))?.name
    const materialsCost = watchedLines.reduce((sum, l) => sum + (Number(l.quantity) || 0) * lineUnitCost(l), 0)
    const servicesCost = watchedServices.reduce((sum, l) => sum + (Number(l.quantity) || 0) * netFromGross(Number(l.gross_price) || 0, vatMultiplier), 0)
    const costs = {
        materials: materialsCost,
        services: servicesCost,
        total: materialsCost + servicesCost,
        perYieldUnit: yieldQuantity > 0 ? (materialsCost + servicesCost) / yieldQuantity : 0,
    }

    const overrideSubtitle = selectedVariant
            ? `${getDomainConceptTitle('ldm')} • Variante: ${selectedVariant.variant_display_name || selectedVariant.name}`
            : (selectedProduct && selectedProduct.has_variants)
                ? `${getDomainConceptTitle('ldm')} • Plantilla Base: ${selectedProduct.name}`
                : selectedProduct
                    ? `${getDomainConceptTitle('ldm')} • P: ${selectedProduct.name}`
                    : `${getDomainConceptTitle('ldm')} • Componentes y servicios de fabricación`

    // ADR-0169: PDF de la LdM desde la salida documental (se usa en planta).
    const bomId = bomToEdit?.id
    const outputRef = useMemo(() => (bomId ? { label: 'production.bom', id: bomId } : null), [bomId])
    const output = useDocumentOutput(outputRef)

    const renderForm = (isView: boolean) => (
                <>
                    <SkeletonShell isLoading={isFetchingInitialData} ariaLabel={`Cargando formulario de ${getDomainConceptTitle('ldm').toLowerCase()}`} className="flex-1 flex flex-col">
                        <Form {...form}>
                            <form id={formId}
                                onSubmit={(e) => {
                                    e.stopPropagation(); form.handleSubmit(onSubmit, (errors) => {
                                        console.log("Validation errors:", errors)
                                        toast.error("Por favor, verifique los campos marcados en rojo")
                                    })(e)
                                }}
                            >
                                <FormStack level="sections">
                                    {/* 📋 HEADER: IDENTIFICACIÓN Y CONFIGURACIÓN */}
                                    <Section.Header title="Identificación" />
                                    <FormGrid>
                                        {/* FILA 1 */}
<FormGrid.Item span={2}>
<FormField
                                            control={form.control as unknown as Control<BOMFormValues>}
                                            name="active"
                                            render={({ field }) => (
                                                <LabeledSwitch
                                                    label={`${getDomainConceptLabel('ldm')} vigente`}
                                                    checked={field.value}
                                                    onCheckedChange={field.onChange}
                                                    description={field.value ? "Es la que se usa para costos, disponibilidad y OT" : "Borrador o versión anterior: no se usa"}
                                                    icon={field.value ? <CheckCircle2 className="h-4 w-4 text-primary" /> : <Workflow className="h-4 w-4 text-muted-foreground/30" />}
                                                    className="h-full"
                                                    color="info"
                                                />
                                            )}
                                        />
                                        </FormGrid.Item>

                                        <FormGrid.Item span={2}>
                                        <FormField
                                            control={form.control as unknown as Control<BOMFormValues>}
                                            name="name"
                                            render={({ field, fieldState }) => (
                                                <LabeledInput
                                                    label={`Nombre de la ${getDomainConceptLabel('ldm')}`}
                                                    required
                                                    placeholder="Ej: Versión Estándar 2024"
                                                    error={fieldState.error?.message}
                                                    {...field}
                                                />
                                            )}
                                        />
                                        </FormGrid.Item>

                                        {/* FILA 2 */}
                                        <FormGrid.Item span="full">
                                            {!initialProduct ? (
                                                <FormGrid>
                                                    <FormGrid.Item span={selectedProduct?.has_variants ? 2 : "full"}>
                                                        <ProductSelector
                                                            label="Producto a fabricar"
                                                            required
                                                            value={selectedProduct?.id}
                                                            onSelect={(p: Product) => setSelectedProduct(p as ProductMinimal)}
                                                            onChange={(val) => {
                                                                if (!val) setSelectedProduct(null)
                                                            }}
                                                            productTypes={['MANUFACTURABLE']}
                                                            shouldResolveVariants={false}
                                                            className="!rounded-sm"
                                                        />
                                                    </FormGrid.Item>

                                                    {selectedProduct?.has_variants && (
                                                        <FormGrid.Item span={2}>
<div className={fadeInClass({ from: "left" })}>
                                                            <LabeledSelect
                                                                label="Variante (opcional)"
                                                                value={selectedVariant?.id?.toString() || "template"}
                                                                onChange={(val) => {
                                                                    if (!val || val === "template") {
                                                                        setSelectedVariant(null)
                                                                        return
                                                                    }
                                                                    const v = variants.find((varnt: ProductMinimal) => varnt.id.toString() === val)
                                                                    setSelectedVariant(v || null)
                                                                }}
                                                                disabled={!!bomToEdit || loadingVariants}
                                                                options={[
                                                                    { value: "template", label: "-- Plantilla Base --" },
                                                                    ...variants.map((v: ProductMinimal) => ({
                                                                        value: v.id.toString(),
                                                                        label: `${v.variant_display_name || v.name} (${v.internal_code || v.code})`
                                                                    }))
                                                                ]}
                                                            />
                                                        </div>
</FormGrid.Item>
                                                    )}
                                                </FormGrid>
                                            ) : (
                                                <LabeledContainer
                                                    label={selectedVariant ? "Variante a fabricar" : (selectedProduct?.has_variants ? "Plantilla base" : "Producto a fabricar")}
                                                >
                                                    <div className="flex h-6 min-w-0 items-center gap-1.5 px-3">
                                                        <Box className="h-3.5 w-3.5 shrink-0 text-primary" />
                                                        <span className="truncate text-sm text-foreground">
                                                            {selectedVariant ? (selectedVariant.variant_display_name || selectedVariant.name) : (selectedProduct?.name || "")}
                                                        </span>
                                                    </div>
                                                </LabeledContainer>
                                            )}
                                        </FormGrid.Item>

                                        <FormGrid.Item span={2}>
                                            <FormField
                                                control={form.control as unknown as Control<BOMFormValues>}
                                                name="yield_uom"
                                                render={({ field, fieldState }) => (
                                                    <UoMSelector
                                                        label="Unidad de rendimiento"
                                                        required
                                                        value={field.value || ""}
                                                        onChange={field.onChange}
                                                        context="sale"
                                                        product={(selectedVariant ?? selectedProduct ?? undefined) as unknown as Parameters<typeof UoMSelector>[0]['product']}
                                                        uoms={uoms}
                                                        error={fieldState.error?.message}
                                                    />
                                                )}
                                            />
                                        </FormGrid.Item>

                                        <FormGrid.Item span={2}>
                                            <FormField
                                                control={form.control as unknown as Control<BOMFormValues>}
                                                name="yield_quantity"
                                                render={({ field, fieldState }) => (
                                                    <LabeledInput
                                                        label="Rendimiento"
                                                        required
                                                        type="number"
                                                        min="0.0001"
                                                        step="any"
                                                        placeholder="1"
                                                        error={fieldState.error?.message}
                                                        {...field}
                                                    />
                                                )}
                                            />
                                        </FormGrid.Item>
                                    </FormGrid>

                                    {/* ═══════════════════════════════════════════════════════════════ */}
                                    {/* SECTION 1: MATERIAS PRIMAS Y COMPONENTES (Stock Materials) */}
                                    {/* ═══════════════════════════════════════════════════════════════ */}
                                    <FormLineItemsTable
                                        icon={Package}
                                        title="Materias Primas y Componentes"
                                        subtitle={`${materialFields.length} ítem(s) definido(s) en la ${getDomainConceptLabel('ldm')}`}
                                        columns={[
                                            { header: "Componente", width: "w-[35%]" },
                                            { header: "Cantidad", width: "w-[10%]" },
                                            { header: "Unidad", width: "w-[15%]" },
                                            { header: "Costo unit.", width: "w-[15%]", align: "right" },
                                            { header: "Costo Total", width: "w-[15%]", align: "right" },
                                            { header: "", width: "w-[10%]" },
                                        ]}
                                        onAdd={isView ? undefined : () => appendMaterial({ component: "", quantity: 1, uom: "", component_cost: 0, notes: "", substitutes: [] })}
                                        addButtonText="Agregar Línea"
                                        footer={
                                            <div className="flex items-center gap-4 pr-12 text-3xs font-bold uppercase tracking-widest">
                                                <span className="text-muted-foreground">Total materiales</span>
                                                <DataCell.Currency value={costs.materials} weight="bold" className="w-auto justify-end text-primary" />
                                            </div>
                                        }
                                    >
                                        <TableBody>
                                            {materialFields.map((field, index) => (
                                                <Fragment key={field.id}>
                                                <TableRow className="hover:bg-primary/5 transition-colors">
                                                    {/* Componente + variante */}
                                                    <TableCell className="py-1 px-3">
                                                        <FormField
                                                            control={form.control as unknown as Control<BOMFormValues>}
                                                            name={`lines.${index}.component`}
                                                            render={({ field: propField, fieldState }) => {
                                                                const compId = form.watch(`lines.${index}.component`)
                                                                const lineVars = lineVariantsCache[compId] || []
                                                                const hasVars = lineVars.length > 0

                                                                if (!hasVars) {
                                                                    return (
                                                                        <MaterialSelector
                                                                            value={propField.value}
                                                                            onSelect={(p) => {
                                                                                propField.onChange(p.id.toString())
                                                                                form.setValue(`lines.${index}.component_name`, p.name)
                                                                                form.setValue(`lines.${index}.component_code`, p.internal_code || p.code)
                                                                                const baseCost = Number(p.cost_price || 0)
                                                                                const baseUomId = typeof p.uom === 'object' ? p.uom.id.toString() : p.uom?.toString() || ""

                                                                                form.setValue(`lines.${index}.base_cost`, baseCost)
                                                                                form.setValue(`lines.${index}.base_uom`, baseUomId)

                                                                                if (p.uom) {
                                                                                    const uomId = typeof p.uom === 'object' ? p.uom.id.toString() : p.uom.toString()
                                                                                    form.setValue(`lines.${index}.uom`, uomId)
                                                                                    form.setValue(`lines.${index}.uom_name`, typeof p.uom === 'object' ? p.uom.name : "")

                                                                                    const effectiveCost = getEffectiveCost(baseCost, baseUomId, uomId)
                                                                                    form.setValue(`lines.${index}.component_cost`, effectiveCost)
                                                                                } else {
                                                                                    form.setValue(`lines.${index}.component_cost`, baseCost)
                                                                                }

                                                                                const uomIdForCategory = typeof p.uom === 'object' ? p.uom.id : p.uom
                                                                                if (uomIdForCategory) {
                                                                                    const foundUom = uoms.find((u: UoM) => String(u.id) === String(uomIdForCategory))
                                                                                    if (foundUom) form.setValue(`lines.${index}.component_uom_category`, foundUom.category)
                                                                                }
                                                                                if (p.has_variants) fetchLineVariants(p.id)
                                                                            }}
                                                                            onChange={(val) => propField.onChange(val)}
                                                                            placeholder="Buscar componente..."
                                                                            excludeIds={selectedProduct ? [selectedProduct.id] : []}
                                                                            variant="inline"
                                                                            className={cn(tableInputClass, "w-full text-left", fieldState.error && "border-destructive/50 ring-1 ring-destructive/10")}
                                                                        />
                                                                    )
                                                                }

                                                                return (
                                                                    <div className="flex items-center gap-1">
                                                                        <MaterialSelector
                                                                            value={propField.value}
                                                                            onSelect={(p) => {
                                                                                propField.onChange(p.id.toString())
                                                                                form.setValue(`lines.${index}.component_name`, p.name)
                                                                                form.setValue(`lines.${index}.component_code`, p.internal_code || p.code)
                                                                                const baseCost = Number(p.cost_price || 0)
                                                                                const baseUomId = typeof p.uom === 'object' ? p.uom.id.toString() : p.uom?.toString() || ""

                                                                                form.setValue(`lines.${index}.base_cost`, baseCost)
                                                                                form.setValue(`lines.${index}.base_uom`, baseUomId)

                                                                                if (p.uom) {
                                                                                    const uomId = typeof p.uom === 'object' ? p.uom.id.toString() : p.uom.toString()
                                                                                    form.setValue(`lines.${index}.uom`, uomId)
                                                                                    form.setValue(`lines.${index}.uom_name`, typeof p.uom === 'object' ? p.uom.name : "")

                                                                                    const effectiveCost = getEffectiveCost(baseCost, baseUomId, uomId)
                                                                                    form.setValue(`lines.${index}.component_cost`, effectiveCost)
                                                                                } else {
                                                                                    form.setValue(`lines.${index}.component_cost`, baseCost)
                                                                                }

                                                                                const uomIdForCategory = typeof p.uom === 'object' ? p.uom.id : p.uom
                                                                                if (uomIdForCategory) {
                                                                                    const foundUom = uoms.find((u: UoM) => String(u.id) === String(uomIdForCategory))
                                                                                    if (foundUom) form.setValue(`lines.${index}.component_uom_category`, foundUom.category)
                                                                                }
                                                                                if (p.has_variants) fetchLineVariants(p.id)
                                                                            }}
                                                                            onChange={(val) => propField.onChange(val)}
                                                                            placeholder="Buscar..."
                                                                            excludeIds={selectedProduct ? [selectedProduct.id] : []}
                                                                            variant="inline"
                                                                            className={cn(tableInputClass, "flex-1 text-left", fieldState.error && "border-destructive/50 ring-1 ring-destructive/10")}
                                                                        />
                                                                        <LabeledSelect
                                                                            value={form.watch(`lines.${index}.component`)}
                                                                            onChange={(val) => {
                                                                                form.setValue(`lines.${index}.component`, val)
                                                                                const v = lineVars.find((vr: { id: string | number }) => vr.id.toString() === val)
                                                                                if (v) {
                                                                                    form.setValue(`lines.${index}.component_name`, v.variant_display_name || v.name)
                                                                                    form.setValue(`lines.${index}.component_code`, v.internal_code || v.code)

                                                                                    const baseCost = Number(v.cost_price || 0)
                                                                                    const baseUomId = typeof v.uom === 'object' ? (v.uom as UoM).id.toString() : v.uom?.toString() || ""

                                                                                    form.setValue(`lines.${index}.base_cost`, baseCost)
                                                                                    form.setValue(`lines.${index}.base_uom`, baseUomId)

                                                                                    if (v.uom_category) form.setValue(`lines.${index}.component_uom_category` as unknown as `lines.${number}.component_uom_category`, v.uom_category)

                                                                                    const currentLineUom = form.getValues(`lines.${index}.uom`)
                                                                                    const effectiveCost = getEffectiveCost(baseCost, baseUomId, currentLineUom)
                                                                                    form.setValue(`lines.${index}.component_cost`, effectiveCost)
                                                                                }
                                                                            }}
                                                                            variant="inline"
                                                                            className={cn(tableInputClass, "w-[40px] bg-primary/5")}
                                                                            options={lineVars.map(v => ({ value: v.id.toString(), label: v.variant_display_name || v.name }))}
                                                                        />
                                                                    </div>
                                                                )
                                                            }}
                                                        />
                                                    </TableCell>

                                                    {/* Cantidad */}
                                                    <TableCell className="py-2 px-3 text-center">
                                                        <FormField
                                                            control={form.control as unknown as Control<BOMFormValues>}
                                                            name={`lines.${index}.quantity`}
                                                            render={({ field, fieldState }) => (
                                                                <input type="number" step="1" {...field} className={cn(tableInputClass, "text-center tabular-nums", fieldState.error && "border-destructive/50 ring-1 ring-destructive/10")} />
                                                            )}
                                                        />
                                                    </TableCell>

                                                    {/* Unidad */}
                                                    <TableCell className="py-1 px-3">
                                                        <FormField
                                                            control={form.control as unknown as Control<BOMFormValues>}
                                                            name={`lines.${index}.uom`}
                                                            render={({ field, fieldState }) => {
                                                                const quantity = Number(form.watch(`lines.${index}.quantity`)) || 1
                                                                return (
                                                                    <UoMSelector
                                                                        context="bom"
                                                                        categoryId={Number(form.watch(`lines.${index}.component_uom_category`)) || undefined}
                                                                        value={field.value || ""}
                                                                        onChange={(val) => {
                                                                            field.onChange(val)
                                                                            const selectedUom = uoms.find((u: { id: string | number }) => u.id.toString() === val)
                                                                            if (selectedUom) {
                                                                                form.setValue(`lines.${index}.uom_name`, selectedUom.name)

                                                                                // RE-CALCULATE COST BASED ON NEW UOM
                                                                                const baseCost = form.getValues(`lines.${index}.base_cost`) || 0
                                                                                const baseUomId = form.getValues(`lines.${index}.base_uom`) || ""

                                                                                if (baseUomId) {
                                                                                    const effectiveCost = getEffectiveCost(baseCost, baseUomId, val)
                                                                                    form.setValue(`lines.${index}.component_cost`, effectiveCost)
                                                                                }
                                                                            }
                                                                        }}
                                                                        uoms={uoms}
                                                                        variant="inline"
                                                                        showConversionHint={false}
                                                                        quantity={quantity}
                                                                        label=""
                                                                        className={cn(tableInputClass, fieldState.error && "border-destructive/50 ring-1 ring-destructive/10")}
                                                                    />
                                                                )
                                                            }}
                                                        />
                                                    </TableCell>

                                                    {/* Costo Est. */}
                                                    <TableCell className="py-1 px-3">
                                                        <DataCell.Currency
                                                            value={lineUnitCost(form.watch(`lines.${index}`))}
                                                            className="justify-end text-muted-foreground pr-1"
                                                            weight="medium"
                                                        />
                                                    </TableCell>

                                                    {/* Costo Total */}
                                                    <TableCell className="py-1 px-3">
                                                        <DataCell.Currency
                                                            value={(Number(form.watch(`lines.${index}.quantity`)) || 0) * lineUnitCost(form.watch(`lines.${index}`))}
                                                            className="justify-end text-primary pr-1"
                                                            weight="bold"
                                                        />
                                                    </TableCell>

                                                    {/* Eliminar */}
                                                    <TableCell className="py-2 px-3 text-center">
                                                        <IconButton
                                                            onClick={() => removeMaterial(index)}
                                                            disabled={isView}
                                                            className="h-control-sm w-8 text-muted-foreground/30 hover:text-destructive"
                                                            title="Eliminar línea"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </IconButton>
                                                    </TableCell>
                                                </TableRow>
                                                <TableRow className="hover:bg-transparent">
                                                    <TableCell colSpan={6} className="p-0">
                                                        <BOMLineSubstitutesSection
                                                            form={form as unknown as React.ComponentProps<typeof BOMLineSubstitutesSection>["form"]}
                                                            lineIndex={index}
                                                            excludeIds={usedComponentIds}
                                                            disabled={isView}
                                                        />
                                                    </TableCell>
                                                </TableRow>
                                                </Fragment>
                                            ))}
                                        </TableBody>
                                    </FormLineItemsTable>

                                    {form.formState.errors.lines && (
                                        <Banner tone="destructive" className="mt-2">
                                            {(() => {
                                                const linesRoot = (form.formState.errors.lines as unknown as { root?: { message?: string } }).root
                                                return linesRoot?.message
                                                    ? linesRoot.message
                                                    : `Hay errores en ${Object.keys(form.formState.errors.lines).length} componente(s). Verifique los campos en rojo.`
                                            })()}
                                        </Banner>
                                    )}

                                    {/* ═══════════════════════════════════════════════════════════════ */}
                                    {/* SECTION 2: SERVICIOS TERCERIZADOS (Outsourced Services) */}
                                    {/* ═══════════════════════════════════════════════════════════════ */}
                                    <FormLineItemsTable
                                        icon={Truck}
                                        title="Servicios Tercerizados"
                                        subtitle={`${serviceFields.length} servicio(s) · Se pre-llenan en la ${getDomainConceptCode('ot')} al fabricar`}
                                        columns={[
                                            { header: "Servicio", width: "w-[22%]" },
                                            { header: "Proveedor", width: "w-[22%]" },
                                            { header: "Cantidad", width: "w-[8%]" },
                                            { header: "Unidad", width: "w-[14%]" },
                                            { header: "Bruto Unit.", width: "w-[14%]", align: "right", className: "text-primary" },
                                            { header: "Doc.", width: "w-[10%]" },
                                            { header: "", width: "w-[10%]" },
                                        ]}
                                        onAdd={isView ? undefined : () => appendService({
                                            component: "", quantity: 1, uom: "",
                                            supplier: "", supplier_name: "",
                                            gross_price: 0, document_type: "FACTURA", notes: ""
                                        })}
                                        addButtonText="Agregar Servicio"
                                        footer={
                                            <div className="flex items-center gap-4 pr-12 text-3xs font-bold uppercase tracking-widest">
                                                <span className="text-muted-foreground">Total servicios (neto)</span>
                                                <DataCell.Currency value={costs.services} weight="bold" className="w-auto justify-end text-primary" />
                                            </div>
                                        }
                                    >
                                        <TableBody>
                                            {serviceFields.map((field, index) => (
                                                <TableRow key={field.id} className="hover:bg-primary/5 transition-colors">
                                                    {/* Servicio */}
                                                    <TableCell className="py-1 px-3">
                                                        <FormField
                                                            control={form.control as unknown as Control<BOMFormValues>}
                                                            name={`service_lines.${index}.component`}
                                                            render={({ field: propField, fieldState }) => {
                                                                const compId = form.watch(`service_lines.${index}.component`)
                                                                const lineVars = lineVariantsCache[compId] || []
                                                                const hasVars = lineVars.length > 0

                                                                if (!hasVars) {
                                                                    return (
                                                                        <ServiceSelector
                                                                            value={propField.value}
                                                                            onSelect={(p) => {
                                                                                propField.onChange(p.id.toString())
                                                                                form.setValue(`service_lines.${index}.component_name`, p.name)
                                                                                if (p.uom) {
                                                                                    const uomId = typeof p.uom === 'object' ? p.uom.id.toString() : p.uom.toString()
                                                                                    form.setValue(`service_lines.${index}.uom`, uomId)
                                                                                }
if (p.has_variants) fetchLineVariants(p.id)
                                                                             }}
                                                                            onChange={(val) => propField.onChange(val)}
                                                                            placeholder="Buscar servicio..."
                                                                            variant="inline"
                                                                            className={cn(tableInputClass, "w-full text-left", fieldState.error && "border-destructive/50 ring-1 ring-destructive/10")}
                                                                        />
                                                                    )
                                                                }

                                                                return (
                                                                    <div className="flex items-center gap-1">
                                                                        <ServiceSelector
                                                                            value={propField.value}
                                                                            onSelect={(p) => {
                                                                                propField.onChange(p.id.toString())
                                                                                form.setValue(`service_lines.${index}.component_name`, p.name)
                                                                                if (p.uom) {
                                                                                    const uomId = typeof p.uom === 'object' ? p.uom.id.toString() : p.uom.toString()
                                                                                    form.setValue(`service_lines.${index}.uom`, uomId)
                                                                                }
 if (p.has_variants) fetchLineVariants(p.id)
                                                                             }}
                                                                            onChange={(val) => propField.onChange(val)}
                                                                            placeholder="Buscar..."
                                                                            variant="inline"
                                                                            className={cn(tableInputClass, "flex-1 text-left", fieldState.error && "border-destructive/50 ring-1 ring-destructive/10")}
                                                                        />
                                                                        <LabeledSelect
                                                                            variant="inline"
                                                                            value={form.watch(`service_lines.${index}.component`)}
                                                                            onChange={(val) => {
                                                                                form.setValue(`service_lines.${index}.component`, val)
                                                                                const v = lineVars.find((vr: { id: string | number }) => vr.id.toString() === val)
                                                                                if (v) {
                                                                                    form.setValue(`service_lines.${index}.component_name`, v.variant_display_name || v.name)
                                                                                    // Service lines do not have component_uom_category
                                                                                }
                                                                            }}
                                                                            className={cn(tableInputClass, "w-[40px] bg-primary/5")}
                                                                            options={lineVars.map(v => ({ value: v.id.toString(), label: v.variant_display_name || v.name }))}
                                                                        />
                                                                    </div>
                                                                )
                                                            }}
                                                        />
                                                    </TableCell>

                                                    {/* Proveedor */}
                                                    <TableCell className="py-1 px-3">
                                                        <FormField
                                                            control={form.control as unknown as Control<BOMFormValues>}
                                                            name={`service_lines.${index}.supplier`}
                                                            render={({ field, fieldState }) => (
                                                                <AdvancedContactSelector
                                                                    value={field.value}
                                                                    onChange={(val: string | null) => {
                                                                        field.onChange(val)
                                                                    }}
                                                                    onSelectContact={(contact) => {
                                                                        if (contact) form.setValue(`service_lines.${index}.supplier_name`, contact.name)
                                                                    }}
                                                                    contactType="SUPPLIER"
                                                                    variant="inline"
                                                                    className={cn(tableInputClass, "text-left", fieldState.error && "border-destructive/50 ring-1 ring-destructive/10")}
                                                                />
                                                            )}
                                                        />
                                                    </TableCell>

                                                    {/* Cantidad */}
                                                    <TableCell className="py-2 px-3 text-center">
                                                        <FormField
                                                            control={form.control as unknown as Control<BOMFormValues>}
                                                            name={`service_lines.${index}.quantity`}
                                                            render={({ field, fieldState }) => (
                                                                <input type="number" step="1" {...field} className={cn(tableInputClass, "text-center tabular-nums", fieldState.error && "border-destructive/50 ring-1 ring-destructive/10")} />
                                                            )}
                                                        />
                                                    </TableCell>

                                                    {/* Unidad */}
                                                    <TableCell className="py-1 px-3">
                                                        <FormField
                                                            control={form.control as unknown as Control<BOMFormValues>}
                                                            name={`service_lines.${index}.uom`}
                                                            render={({ field, fieldState }) => (
                                                                <UoMSelector
                                                                    value={field.value || ""}
                                                                    onChange={(val) => {
                                                                        field.onChange(val)
                                                                        const selectedUom = uoms.find((u: { id: string | number }) => u.id.toString() === val)
                                                                        if (selectedUom) form.setValue(`service_lines.${index}.uom_name`, selectedUom.name)
                                                                    }}
                                                                    uoms={uoms}
                                                                    variant="inline"
                                                                    showConversionHint={false}
                                                                    label=""
                                                                    className={cn(tableInputClass, fieldState.error && "border-destructive/50 ring-1 ring-destructive/10")}
                                                                />
                                                            )}
                                                        />
                                                    </TableCell>

                                                    {/* Bruto Unit. */}
                                                    <TableCell className="py-1 px-3">
                                                        <FormField
                                                            control={form.control as unknown as Control<BOMFormValues>}
                                                            name={`service_lines.${index}.gross_price`}
                                                            render={({ field, fieldState }) => (
                                                                <input
                                                                    type="number"
                                                                    {...field}
                                                                    onFocus={e => e.target.select()}
                                                                    className={cn(tableInputClass, "text-right tabular-nums", fieldState.error && "border-destructive/50 ring-1 ring-destructive/10")}
                                                                />
                                                            )}
                                                        />
                                                    </TableCell>

                                                    {/* Doc. */}
                                                    <TableCell className="py-1 px-3">
                                                        <FormField
                                                            control={form.control as unknown as Control<BOMFormValues>}
                                                            name={`service_lines.${index}.document_type`}
                                                            render={({ field }) => (
                                                                <LabeledSelect
                                                                    value={field.value}
                                                                    onChange={field.onChange}
                                                                    variant="inline"
                                                                    className={tableInputClass}
                                                                    options={allowedDteTypes.map((t: string) => ({ value: t, label: t }))}
                                                                />
                                                            )}
                                                        />
                                                    </TableCell>

                                                    {/* Eliminar */}
                                                    <TableCell className="py-2 px-3 text-center">
                                                        <IconButton
                                                            onClick={() => removeService(index)}
                                                            disabled={isView}
                                                            className="h-control-sm w-8 text-muted-foreground/30 hover:text-destructive"
                                                            title="Eliminar servicio"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </IconButton>
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </FormLineItemsTable>

                                </FormStack>
                            </form>
                        </Form>
                    </SkeletonShell>
                </>
    )

    return (
        <>
            {outputRef && <DocumentPreviewModal {...output.previewState} title={`${getDomainConceptCode('ldm')}-${outputRef.id}`} />}
            <EntityDrawer
                archetype="catalog"
                label="production.bom"
                size="complex"
                record={bomToEdit}
                open={open}
                onOpenChange={onOpenChange}
                output={outputRef ? { onPreview: output.preview, onDownload: output.download, onPrint: output.print } : undefined}
                form={{
                    id: formId,
                    pending: form.formState.isSubmitting,
                    submitLabel: bomToEdit ? "Guardar Cambios" : `Crear ${getDomainConceptLabel('ldm')}`,
                    footerStart: (
                            <dl className="flex items-center gap-6">
                            <div className="flex flex-col gap-0.5">
                                <dt className="text-3xs font-bold uppercase tracking-widest text-muted-foreground">Costo total {getDomainConceptLabel('ldm')}</dt>
                                <dd><DataCell.Currency value={costs.total} weight="medium" className="w-auto justify-start text-sm" /></dd>
                            </div>
                            <div className="flex flex-col gap-0.5">
                                <dt className="text-3xs font-bold uppercase tracking-widest text-muted-foreground">
                                    Costo por {yieldUomName ? yieldUomName.toLowerCase() : "unidad de rendimiento"}
                                </dt>
                                <dd className="flex items-baseline gap-1.5">
                                    <DataCell.Currency value={costs.perYieldUnit} weight="bold" className="w-auto justify-start text-sm" />
                                    {yieldQuantity !== 1 && yieldQuantity > 0 && (
                                        <span className="text-xs text-muted-foreground">rinde {formatQuantity(yieldQuantity)}</span>
                                    )}
                                </dd>
                            </div>
                        </dl>
                    ),
                }}
                identityOptions={{ overrideSubtitle }}
            >
                {(ctx) => renderForm(ctx.readOnly)}
            </EntityDrawer>
        </>
    )
}

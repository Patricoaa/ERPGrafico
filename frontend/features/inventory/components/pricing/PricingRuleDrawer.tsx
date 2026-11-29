"use client"

import React, { useMemo, useState } from "react"
import { useInitializeDrawerForm } from "@/hooks/useInitializeDrawerForm"
import { useForm } from "react-hook-form"
import { type PricingRuleInitialData } from "@/types/forms"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import {
    Form,
    FormField
} from "@/components/ui/form"
import { useUoMs } from "../../hooks/useUoMs"
import type { Product } from "@/types/entities"
import { usePricingRuleMutations } from "../../hooks/usePricingRuleMutations"
import { showApiError } from "@/lib/errors"
import { toast } from "sonner"
import { Layers, Zap, Info } from "lucide-react"
import { buildPricingRulePayload } from './pricingRulePayload'
import { PricingRuleFieldsSection } from './PricingRuleFieldsSection'
import { ProductSelector } from "@/components/selectors/ProductSelector"
import { useSingleProduct } from "../../hooks/useProductSearch"
import { Drawer, CancelButton, LabeledSwitch, FormFooter, FormSplitLayout, SkeletonShell, SubmitButton, Section } from "@/components/shared"
import { formDrawerWidth } from "@/lib/form-widths"
import { useDrawerIdentity, useDrawerMode, usePrintableDrawer, PrintableLayout, type DrawerMode } from "@/features/_shared"

const formSchema = z.object({
    name: z.string().min(2, "El nombre debe tener al menos 2 caracteres"),
    product: z.number().nullable().optional(),
    uom: z.number().nullable().refine((v): boolean => v !== null, "La unidad es obligatoria"),
    operator: z.enum(["GT", "LT", "EQ", "GE", "LE", "BT"]),
    min_quantity: z.string().or(z.number()),
    max_quantity: z.string().or(z.number()).nullable().optional(),
    rule_type: z.enum(["FIXED", "DISCOUNT_PERCENTAGE", "PACKAGE_FIXED"]),
    fixed_price_gross: z.string().or(z.number()).nullable().optional(),
    discount_percentage: z.string().or(z.number()).nullable().optional(),
    start_date: z.string().nullable().optional(),
    end_date: z.string().nullable().optional(),
    priority: z.number(),
    active: z.boolean(),
})

type FormValues = z.infer<typeof formSchema>

interface PricingRuleDrawerProps {
    auditSidebar?: React.ReactNode
    initialData?: PricingRuleInitialData
    onSuccess?: () => void
    open: boolean
    onOpenChange: (open: boolean) => void
    productId?: number
    productName?: string
    mode?: DrawerMode
}

export function PricingRuleDrawer({ auditSidebar, initialData, onSuccess, open, onOpenChange, productId, mode: modeProp }: PricingRuleDrawerProps) {
    const { uoms, isUoMsLoading } = useUoMs()
    const { savePricingRule } = usePricingRuleMutations()
    const isFetchingInitialData = open && isUoMsLoading
    const [selectedProductObj, setSelectedProductObj] = useState<Product | null>(null)
    const { product: loadedProduct } = useSingleProduct(productId ?? null)
    const effectiveProduct = selectedProductObj || loadedProduct || null

    const { mode, isView } = useDrawerMode({ mode: modeProp, initialData })
    const { printRef, handlePrint } = usePrintableDrawer()

    const form = useForm<FormValues>({
        resolver: zodResolver(formSchema),
        defaultValues: {
            name: "",
            rule_type: "FIXED",
            min_quantity: "1",
            priority: 0,
            active: true,
            product: productId || null,
            uom: null,
            operator: "GE",
            max_quantity: null,
            discount_percentage: null,
            start_date: null,
            end_date: null,
        },
    })

    const isBase = initialData?.layer === "BASE"
    const ruleUoms = useMemo(() => uoms.map((u) => ({ ...u, ratio: Number(u.ratio) })), [uoms])

    useInitializeDrawerForm({
        form,
        open,
        initialData,
        mapData: (data) => {
            const getProductId = (p: unknown): number | null => {
                if (typeof p === 'number') return p
                if (typeof p === 'string') return parseInt(p) || null
                if (p && typeof p === 'object' && 'id' in p) return (p as { id: number }).id || null
                return null
            }

            return {
                name: data.name || "",
                rule_type: data.rule_type || "FIXED",
                operator: data.operator ?? "GE",
                min_quantity: data.min_quantity !== undefined ? String(data.min_quantity) : "1",
                max_quantity: data.max_quantity ? String(data.max_quantity) : null,
                fixed_price_gross: data.fixed_price_gross ? String(data.fixed_price_gross) : null,
                discount_percentage: data.discount_percentage ? String(data.discount_percentage) : null,
                priority: data.priority ?? 0,
                active: data.active ?? true,
                product: getProductId(data.product) || productId || null,
                uom: getProductId(data.uom) || null,
                start_date: data.start_date || null,
                end_date: data.end_date || null,
            }
        },
        defaultValues: () => ({
            name: "",
            rule_type: "FIXED" as const,
            min_quantity: "1",
            priority: 0,
            active: true,
            product: productId || null,
            uom: null,
            operator: "GE" as const,
            max_quantity: null,
            fixed_price_gross: null,
            discount_percentage: null,
            start_date: null,
            end_date: null,
        }),
    })

    // uoms vienen reactivos de useUoMs (declarado al inicio del componente).

    async function onSubmit(values: FormValues) {
        try {
            // ADR-0151: solo el bruto viaja al backend.
            const payload = buildPricingRulePayload(values)

            // savePricingRule invalida PRICING_RULES + PRODUCTS_KEYS (los precios
            // computados en la lista de productos cambian) automáticamente.
            await savePricingRule({ id: initialData?.id ?? null, payload })
            toast.success(initialData ? "Regla actualizada correctamente" : "Regla creada correctamente")
            onSuccess?.()
            onOpenChange?.(false)
        } catch (error) {
            showApiError(error, "Error al guardar la regla de precio")
        }
    }

    const renderScope = () => (
        <div className="space-y-6">
            <Section.Header spaced title="Alcance y Estado" icon={Layers} />
            <div className="grid grid-cols-2 gap-4">
                <FormField
                    control={form.control}
                    name="product"
                    render={({ field }) => (
                        <ProductSelector
                            label="Producto Específico (opcional)"
                            value={field.value?.toString() || null}
                            onChange={(val) => {
                                field.onChange(val ? parseInt(val) : null)
                                if (!val) setSelectedProductObj(null)
                            }}
                            onSelect={(p) => setSelectedProductObj(p)}
                            disabled={!!productId}
                            placeholder="Si no se selecciona, aplica a todos"
                            shouldResolveVariants={false}
                        />
                    )}
                />
                <FormField
                    control={form.control}
                    name="active"
                    render={({ field }) => (
                        <LabeledSwitch
                            label="Estado de la Regla"
                            description={field.value ? "Regla activa" : "Regla inactiva"}
                            checked={field.value}
                            onCheckedChange={field.onChange}
                            icon={<Zap className="h-4 w-4 transition-colors" />}
                            className="h-full"
                            color="info"
                        />
                    )}
                />
            </div>
        </div>
    )

    // ADR-0163: la BASE (precio de lista) se edita solo en la ficha del producto.
    const renderBaseNotice = () => (
        <div className="flex items-start gap-3 rounded-md border border-border bg-muted/40 p-4 text-sm">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            <div className="space-y-1">
                <p className="font-medium">El precio base se edita en la ficha del producto.</p>
                <p className="text-muted-foreground">
                    Abra el producto{initialData?.name ? ` «${initialData.name}»` : ""} y use el tab Precios.
                </p>
            </div>
        </div>
    )

    const identity = useDrawerIdentity('inventory.pricingrule', mode, initialData, {
        overrideSubtitle: (
            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                {initialData?.rule_type && (
                    <>
                        <span>{initialData.rule_type === "FIXED" ? "Monto Fijo" : initialData.rule_type === "PACKAGE_FIXED" ? "Paquete Fijo" : "Descuento"}</span>
                        <span className="opacity-30">|</span>
                    </>
                )}
                <span>{form.watch("name") || "Configuración de regla activa"}</span>
            </div>
        ),
        onPrint: handlePrint,
        printable: (mode === 'view' || mode === 'edit') && !!initialData?.id,
    })

    return (
        <>
            {(mode === 'view' || mode === 'edit') && initialData?.id && (
                <PrintableLayout
                    ref={printRef}
                    title="Pricing Rule"
                    displayId={`#${initialData.id}`}
                >
                    <div className="text-4xs space-y-1 mb-2">
                        <div className="flex justify-between">
                            <span>Nombre:</span>
                            <span>{initialData?.name ?? '-'}</span>
                        </div>
                        <div className="flex justify-between">
                            <span>Tipo:</span>
                            <span>{initialData?.rule_type ?? '-'}</span>
                        </div>
                    </div>
                </PrintableLayout>
            )}
            <Drawer
                fillContent
                contentClassName="p-0"
                open={open}
                onOpenChange={onOpenChange}
                side="left"
                defaultSize={formDrawerWidth("complex", !!initialData)}
                mode={mode}
                title={identity.title}
                headerActions={identity.headerActions}
                subtitle={identity.subtitle}
                icon={identity.icon}
                footer={isView || isBase ? undefined : (
                    <FormFooter
                        actions={
                            <>
                                <CancelButton onClick={() => onOpenChange(false)} />
                                <SubmitButton type="submit" form="pricing-rule-form">
                                    {mode === 'create' ? "Crear Regla" : "Guardar Cambios"}
                                </SubmitButton>
                            </>
                        }
                    />
                )}
            >
                <FormSplitLayout
                    className="space-y-6 p-6"
                    collapsible
                    collapseStorageKey="erpgrafico.drawer.sidebar.pricing_rule"
                    showSidebar={!!initialData?.id}
                    sidebar={auditSidebar}
                >
                    <SkeletonShell isLoading={isFetchingInitialData} ariaLabel="Cargando formulario de regla de precio" className="flex-1 flex flex-col">
                        <Form {...form}>
                            <form id="pricing-rule-form" onSubmit={form.handleSubmit(onSubmit)} className="h-full flex flex-col">
                                <fieldset disabled={isView} className="contents">
                                    <div className="space-y-6">
                                        {isBase ? renderBaseNotice() : (
                                            <>
                                                {renderScope()}
                                                <PricingRuleFieldsSection
                                                    control={form.control}
                                                    prefix=""
                                                    uoms={ruleUoms}
                                                    product={effectiveProduct as unknown as React.ComponentProps<typeof PricingRuleFieldsSection>["product"]}
                                                />
                                            </>
                                        )}
                                    </div>
                                </fieldset>
                            </form>
                        </Form>
                    </SkeletonShell>
                </FormSplitLayout>
            </Drawer>
        </>
    )
}

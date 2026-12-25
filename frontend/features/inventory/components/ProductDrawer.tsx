"use client"

import {type UoM, type Product, type ProductType} from "@/types/entities"
import { getDomainConceptTitle } from "@/lib/entity-registry"
import { documentHref } from "@/lib/document-navigation"

import { createPortal } from "react-dom"
import { lazy, Suspense, useId, useRef, useState, useEffect, useMemo, useCallback } from "react"
import { useInitializeDrawerForm } from "@/hooks/useInitializeDrawerForm"
import { useForm, type FieldErrors, type FieldPath, type Resolver } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { toast } from "sonner"
import { resolveMediaUrl } from "../api/inventoryApi"
import { useConvertToVariants } from "../hooks/useConvertToVariants"
import { useProducts } from "../hooks/useProducts"
import { useUoMs } from "../hooks/useUoMs"
import { useWarehouses } from "../hooks/useWarehouses"
import { type ProductInitialData } from "@/types/forms"
import {CalendarClock, Package, Truck, Layers, Factory, DollarSign, Info} from "lucide-react"
import { isService } from "@/lib/product-traits"
import { applyApiFieldErrors, errorEnvelope, getFieldErrorMessage, showApiError } from "@/lib/errors"
import { Form } from "@/components/ui/form"

import { useAuth } from "@/contexts/AuthContext"
import { useOptionalGlobalModalActions } from '@/components/providers/GlobalModalProvider'
import { BaseModal, FormStack, SkeletonShell } from '@/components/shared'
import { Button } from "@/components/ui/button"
// Removed Badge import for governance compliance

import { EntityDrawer, type EntityDrawerTab } from "@/features/_shared"
import { ChartColumn } from "lucide-react"
import { ProductAnalyticsModal } from "./ProductAnalyticsModal"

// Product subcomponents and schema
import { inheritedAdjustments, pricingFormFromRead, pricingSubmitPayload } from "./product/pricingForm"
import { VariantSetModal } from "./product/VariantSetModal"
import { ProductBasicInfo } from "./product/ProductBasicInfo"
import { ProductManufacturingTab } from "./product/ProductManufacturingTab"
import { ProductVariantsTab } from "./product/ProductVariantsTab"
import { ProductInventoryTab } from "./product/ProductInventoryTab"
import { ProductPriceEditor } from "./product/ProductPriceEditor"
import { VariantPricesSection } from "./product/VariantPricesSection"
import { editedVariants, variantUpdateRows } from "./product/variantPricing"
import { productSchema, variantSchema, type ProductFormValues } from "./product/schema"
import type { Product as InventoryProduct } from "../types"
import type { SaveVariantRow } from "../utils/variantDraft"


// Suscripciones del servicio (ADR-0215): lazy, compras ya importa inventario (sin ciclo, ADR-0180).
const ProductSubscriptionsPanel = lazy(() =>
    import("@/features/purchasing").then((m) => ({ default: m.ProductSubscriptionsPanel })),
)

interface ProductDrawerProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    initialData?: ProductInitialData
    onSuccess: () => void
    /** Fired as soon as the create is persisted (before the "Producto creado" prompt). */
    onCreated?: (product: ProductInitialData) => void
    lockedType?: string
    variantMode?: boolean
    /** The detail (with `edit_lock`) is still loading (ADR-0170): the form stays disabled. */
    recordPending?: boolean
}

function toProductInitialData(product: InventoryProduct): ProductInitialData {
    let productType: ProductType
    switch (product.product_type) {
        case "STORABLE":
        case "SERVICE":
        case "MANUFACTURABLE":
            productType = product.product_type
            break
        default:
            throw new Error(`Tipo de producto inesperado: ${product.product_type}`)
    }
    return {
        ...product,
        product_type: productType,
        manufacturable_quantity: product.manufacturable_quantity ?? undefined,
    }
}

/** Interruptores que una variante comparte con su plantilla (ADR-0238). */
const SHARED_FLAGS = [
    "track_inventory", "can_be_purchased", "allows_immediate_delivery",
    "mfg_enable_prepress", "mfg_enable_press", "mfg_enable_postpress",
    "mfg_prepress_design", "mfg_prepress_specs", "mfg_prepress_folio",
    "mfg_press_offset", "mfg_press_digital", "mfg_postpress_finishing", "mfg_postpress_binding",
] as const satisfies readonly (keyof ProductFormValues)[]

export function ProductDrawer({ open, onOpenChange, initialData, onSuccess, onCreated, lockedType, variantMode = false, recordPending = false }: ProductDrawerProps) {
    const modals = useOptionalGlobalModalActions()
    const [createdProduct, setCreatedProduct] = useState<ProductInitialData | undefined>()
    const [postCreatePromptOpen, setPostCreatePromptOpen] = useState(false)
    const effectiveInitialData = createdProduct ?? initialData

    const { saveProduct, fetchProductById, products, isLoading: isLoadingProducts } = useProducts()
    const { uoms, isUoMsLoading: isLoadingUoMs } = useUoMs()
    const { warehouses, isLoading: isLoadingWarehouses } = useWarehouses()

    // Unique per instance: the page keeps a closed creation drawer mounted next to the record's one.
    const formId = useId()

    const [loading, setLoading] = useState(false)
    const [imagePreview, setImagePreview] = useState<string | null>(null)
    const [variantsRefreshKey] = useState(0)
    const [prevOpen, setPrevOpen] = useState(open)
    const [converting, setConverting] = useState(false)

    if (open !== prevOpen) {
        setPrevOpen(open)
        if (!open) {
            setCreatedProduct(undefined)
            setPostCreatePromptOpen(false)
            setConverting(false)
        }
    }

    // Compuesto desde los hooks de reads — el padre lo expone como prop para
    // que paneles internos (tabs) reaccionen al boot.
    const isFetchingInitialData = open && (isLoadingUoMs || isLoadingWarehouses || isLoadingProducts)

    const [activeTab, setActiveTab] = useState("general")
    const [insightsOpen, setInsightsOpen] = useState(false)
    const { can } = useAuth()
    const { convertToVariants } = useConvertToVariants()

    const productDefaultValues = useMemo(() => effectiveInitialData ? {
        code: effectiveInitialData.code || "",
        name: effectiveInitialData.name || "————————————",
        product_type: effectiveInitialData.product_type || "STORABLE",
        can_be_sold: effectiveInitialData.can_be_sold ?? true,
        has_bom: effectiveInitialData.has_bom ?? false,
        has_variants: effectiveInitialData.has_variants ?? false,
        barcodes: effectiveInitialData.barcodes ?? [],
    } : {
        code: "",
        internal_code: "",
        barcodes: [],
        name: "",
        category: "",
        product_type: lockedType || "STORABLE",
        can_be_sold: true,
        can_be_purchased: true,
        pricing: pricingFormFromRead(undefined),
        uom: "",
        sale_uom: "",
        purchase_uom: "",
        allowed_sale_uoms: [],
        receiving_warehouse: "",
        track_inventory: true,
        image: undefined,
        has_bom: false,
        mfg_enable_prepress: false,
        mfg_enable_press: false,
        mfg_enable_postpress: false,
        mfg_prepress_design: false,
        mfg_prepress_specs: false,
        mfg_prepress_folio: false,
        mfg_press_offset: false,
        mfg_press_digital: false,
        mfg_postpress_finishing: false,
        mfg_postpress_binding: false,
        allows_immediate_delivery: false,
        boms: [],
        has_variants: false,
        parent_template: null,
        attribute_values: [],
        variant_display_name: "",
            variant_edits: {},
            new_variants: [],
    }, [effectiveInitialData, lockedType])

    const form = useForm<ProductFormValues>({
        resolver: zodResolver(effectiveInitialData?.parent_template ? variantSchema : productSchema) as unknown as Resolver<ProductFormValues>,
        defaultValues: productDefaultValues,
    })

    // Helper function to map field errors to tabs
    const getTabsWithErrors = useCallback(() => {
        const errors = form.formState.errors
        const tabErrors: { [key: string]: number } = {}

        // General tab fields
        const generalFields = ['name', 'category', 'product_type', 'can_be_sold', 'can_be_purchased', 'code']
        generalFields.forEach(field => {
            if (errors[field as keyof typeof errors]) {
                tabErrors['general'] = (tabErrors['general'] || 0) + 1
            }
        })

        // Pricing tab fields (ADR-0163: base + ajustes bajo `pricing.*`)
        const pricingFields = ['pricing', 'sale_uom']
        pricingFields.forEach(field => {
            if (errors[field as keyof typeof errors]) {
                tabErrors['pricing'] = (tabErrors['pricing'] || 0) + 1
            }
        })

        for (const edit of Object.values(errors.variant_edits ?? {})) {
            if (!edit || typeof edit !== "object") continue
            for (const [field, tab] of Object.entries({ name: "variants", base: "pricing", barcodes: "logistics" })) {
                if (field in edit) tabErrors[tab] = (tabErrors[tab] || 0) + 1
            }
        }

        // Manufacturing tab fields
        const mfgFields = ['boms', 'has_bom', 'allows_immediate_delivery']
        mfgFields.forEach(field => {
            if (errors[field as keyof typeof errors]) {
                tabErrors['manufacturing'] = (tabErrors['manufacturing'] || 0) + 1
            }
        })

        // Logistics tab fields
        const logisticsFields = ['uom', 'purchase_uom', 'allowed_sale_uoms', 'receiving_warehouse', 'preferred_supplier', 'barcodes']
        logisticsFields.forEach(field => {
            if (errors[field as keyof typeof errors]) {
                tabErrors['logistics'] = (tabErrors['logistics'] || 0) + 1
            }
        })

        return tabErrors
    }, [form.formState.errors])

    // Memoize tab errors to prevent redundant re-renders of the entire form
    const tabErrors = useMemo(() => getTabsWithErrors(), [getTabsWithErrors])

    const productType = form.watch("product_type")
    const isServiceType = isService({ product_type: productType })
    const hasBom = form.watch("has_bom")
    const canBeSold = form.watch("can_be_sold")
    // ADR-0215: solo un servicio que se compra admite suscripciones (lo valida el backend).
    const showsSubscriptions = isServiceType && !!form.watch("can_be_purchased") && !!effectiveInitialData?.id
    const hasVariants = form.watch("has_variants")

    // Effect 1: Product-type-driven business rules.
    // Fires only when product_type changes. Each branch is idempotent — setValue
    // is guarded by getValues comparison to avoid spurious notifications.
    // The immediate-delivery rules live in ProductManufacturingTab's switch handler — not
    // here — to avoid cross-component cascade.
    // A Bien defaults to tracked stock only when the user picks the type: an existing Bien
    // without stock (ADR-0215, the former consumable) keeps its choice when the form opens.
    const ruledType = useRef(productType)
    useEffect(() => {
        const opts = { shouldDirty: false, shouldValidate: false, shouldTouch: false }
        const typeChanged = ruledType.current !== productType
        ruledType.current = productType

        if (productType === "STORABLE") {
            const isNew = !effectiveInitialData?.id
            if ((typeChanged || isNew) && !form.getValues("track_inventory") && !form.getValues("allows_immediate_delivery")) {
                form.setValue("track_inventory", true, opts)
            }
        } else if (productType === "MANUFACTURABLE") {
            if (form.getValues("can_be_purchased")) form.setValue("can_be_purchased", false, opts)
        } else if (productType === "SERVICE") {
            if (form.getValues("track_inventory")) form.setValue("track_inventory", false, opts)
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [productType])

    // Effect 2: Tab redirect when active tab becomes invalid.
    // Pure read of derived state — never mutates form fields.
    useEffect(() => {
        const isTabValid = (tab: string): boolean => {
            switch (tab) {
                case "general": return true
                case "manufacturing": return productType === 'MANUFACTURABLE' || hasBom
                case "logistics": return ['STORABLE', 'MANUFACTURABLE', 'SERVICE'].includes(productType)
                case "subscriptions": return showsSubscriptions
                case "pricing": return canBeSold
                case "variants": return hasVariants && !variantMode
                default: return false
            }
        }

        if (!isTabValid(activeTab) && activeTab !== "general") {
            setActiveTab("general")
        }
    }, [productType, hasBom, canBeSold, hasVariants, activeTab, variantMode, showsSubscriptions])

    // Synchronize allowed_sale_uoms with base UoM and filter incompatible units
    const stockUomId = form.watch("uom")
    useEffect(() => {
        if (!stockUomId) return

        const currentAllowed = form.getValues("allowed_sale_uoms") || []
        const currentSaleUom = form.getValues("sale_uom")
        const stockUom = uoms.find(u => u.id.toString() === stockUomId.toString())

        if (!stockUom) return

        // 1. Filter out UoMs that are not in the same category
        const filteredAllowed = currentAllowed.filter(id => {
            const u = uoms.find(uom => uom.id.toString() === id.toString())
            return u?.category === stockUom.category
        })

        // 2. Ensure stock UoM is always in allowed_sale_uoms
        if (!filteredAllowed.includes(stockUomId.toString())) {
            filteredAllowed.push(stockUomId.toString())
        }

        // 3. Update if changed
        if (JSON.stringify(filteredAllowed.sort()) !== JSON.stringify(currentAllowed.sort())) {
            form.setValue("allowed_sale_uoms", filteredAllowed)
        }

        // 4. Default sale_uom to base if not set or no longer allowed
        if (!currentSaleUom || !filteredAllowed.includes(currentSaleUom.toString())) {
            form.setValue("sale_uom", stockUomId.toString())
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [stockUomId, uoms])

    // uoms / warehouses / products / pricingRules vienen de hooks reactivos
    // (useUoMs / useWarehouses / useProducts) declarados
    // arriba. No hace falta fetch imperativo ni Promise.all — TanStack Query
    // re-fetchea automáticamente cuando productId / initialData.id cambia.

    useInitializeDrawerForm({
        form,
        open,
        initialData: effectiveInitialData,
        recordPending,
        mapData: (data) => {
            setActiveTab("general")
            setImagePreview(resolveMediaUrl(data.image) || null)
            const getId = (val: unknown): string => {
                if (val == null) return ""
                if (typeof val === "object" && val !== null && "id" in val) return String((val as { id: unknown }).id)
                return String(val)
            }

            return {
                code: data.code || "",
                internal_code: data.internal_code || "",
                barcodes: data.barcodes ?? [],
                name: data.name || "",
                category: getId(data.category),
                product_type: data.product_type || "STORABLE",
                pricing: pricingFormFromRead(data.pricing),
                uom: getId(data.uom),
                sale_uom: getId(data.sale_uom) || getId(data.uom),
                purchase_uom: getId(data.purchase_uom) || getId(data.uom),
                allowed_sale_uoms: (data.allowed_sale_uoms && data.allowed_sale_uoms.length > 0)
                    ? data.allowed_sale_uoms.map(u => getId(u))
                    : (data.uom ? [getId(data.uom)] : []),
                receiving_warehouse: getId(data.receiving_warehouse),
                track_inventory: data.track_inventory ?? true,
                can_be_sold: data.can_be_sold ?? true,
                can_be_purchased: data.product_type === 'MANUFACTURABLE' ? false : (data.can_be_purchased ?? true),
                has_bom: data.has_bom ?? false,
                mfg_enable_prepress: data.mfg_enable_prepress ?? false,
                mfg_enable_press: data.mfg_enable_press ?? false,
                mfg_enable_postpress: data.mfg_enable_postpress ?? false,
                mfg_prepress_design: data.mfg_prepress_design ?? false,
                mfg_prepress_specs: data.mfg_prepress_specs ?? false,
                mfg_prepress_folio: data.mfg_prepress_folio ?? false,
                mfg_press_offset: data.mfg_press_offset ?? false,
                mfg_press_digital: data.mfg_press_digital ?? false,
                mfg_postpress_finishing: data.mfg_postpress_finishing ?? false,
                mfg_postpress_binding: data.mfg_postpress_binding ?? false,
                allows_immediate_delivery: data.allows_immediate_delivery ?? false,
                has_variants: data.has_variants ?? false,
                parent_template: data.parent_template?.toString() || null,
                attribute_values: data.attribute_values?.map((v: unknown) => String(v)) || [],
                variant_display_name: data.variant_display_name || "",
                variant_edits: {},
                new_variants: [],
                boms: data.boms?.map(b => ({
                    id: b.id,
                    name: b.name || "",
                    active: b.active || false,
                    lines: b.lines.map(l => ({
                        id: l.id,
                        component: l.component?.toString() || "",
                        quantity: parseFloat(String(l.quantity)) || 0,
                        uom: l.uom?.toString() || undefined,
                        notes: l.notes || ""
                    }))
                })) || [],
                preferred_supplier: getId(data.preferred_supplier),
                // Sin archivo nuevo. La clave debe existir: `ProductImageUpload` registra `image` y
                // una clave ausente en los valores iniciales deja el formulario sucio al abrir.
                image: undefined,
            } as Partial<ProductFormValues>
        },
        defaultValues: () => {
            setActiveTab("general")
            setImagePreview(null)
            return {
                code: "",
                internal_code: "",
                barcodes: [],
                name: "",
                category: "",
                product_type: lockedType || "STORABLE",
                pricing: pricingFormFromRead(undefined),
                uom: "",
                sale_uom: "",
                purchase_uom: "",
                allowed_sale_uoms: [],
                track_inventory: true,
                can_be_sold: true,
                can_be_purchased: true,
                image: undefined,
                has_bom: false,
                mfg_enable_prepress: false,
                mfg_enable_press: false,
                mfg_enable_postpress: false,
                mfg_prepress_design: false,
                mfg_prepress_specs: false,
                mfg_prepress_folio: false,
                mfg_press_offset: false,
                mfg_press_digital: false,
                mfg_postpress_finishing: false,
                mfg_postpress_binding: false,
                allows_immediate_delivery: false,
                boms: [],
                has_variants: false,
                parent_template: null,
                attribute_values: [],
                variant_display_name: "",
            variant_edits: {},
            new_variants: [],
                preferred_supplier: "",
            }
        },
    })

    const FIELD_LABELS: Record<string, string> = {
        name: "Nombre Comercial",
        code: "SKU",
        barcodes: "Códigos de barras",
        category: "Categoría",
        product_type: "Tipo de Producto",
        pricing: "Precio de Venta",
        variant_edits: "Datos de las variantes",
        uom: "Unidad de Medida Stock",
        sale_uom: "Unidad de Medida Venta",
        purchase_uom: "Unidad de Medida Compra",
        receiving_warehouse: "Bodega de Recepción",
        boms: getDomainConceptTitle('ldm'),
        attribute_values: "Valores de Atributos"
    };

    const onSubmitError = (errors: FieldErrors<ProductFormValues>) => {
        console.log("Form validation errors:", errors)
        const tabsWithErrors = getTabsWithErrors()
        const firstErrorTab = Object.keys(tabsWithErrors)[0]

        // Create list of missing fields
        const missingFields = Object.keys(errors)
            .map(key => FIELD_LABELS[key] || key) // Use mapped name or fallback to key
            .map(label => `• ${label}`)
            .join("\n")

        if (firstErrorTab) {
            setActiveTab(firstErrorTab)
            toast.error("Formulario incompleto", {
                description: (
                    <div className="flex flex-col gap-1">
                        <span>Por favor complete los siguientes campos:</span>
                        <pre className="mt-2 font-sans text-xs text-muted-foreground whitespace-pre-wrap">
                            {missingFields}
                        </pre>
                    </div>
                ),
                duration: 5000,
            })
        }
    }

    const onSubmit = async (data: ProductFormValues) => {
        setLoading(true)
        try {
            const formData = new FormData()
            if (data.code && data.code.trim()) {
                formData.append('code', data.code.trim())
            }
            // Una variante solo envía su nombre si se editó: reenviar el automático de una ficha
            // abierta antes de renombrar la plantilla lo convertiría en personalizado (ADR-0238).
            if (!data.parent_template || form.formState.dirtyFields.name) formData.append('name', data.name)
            // ADR-0163: precio base + ajustes como reglas; solo el bruto (ADR-0151).
            const pricing = pricingSubmitPayload(data.pricing, {
                canBeSold: data.can_be_sold,
                productType: data.product_type,
                isVariant: !!effectiveInitialData?.parent_template,
                knowsAdjustments: !effectiveInitialData?.id || !!effectiveInitialData?.pricing,
            })
            if (pricing) formData.append('pricing', JSON.stringify(pricing))
            // La lista reemplaza a la guardada: solo se envía si se llegó a leer (o el producto es nuevo).
            if (!effectiveInitialData?.id || effectiveInitialData.barcodes) {
                formData.append('barcodes', JSON.stringify(data.barcodes))
            }

            const appendValid = (key: string, val: unknown) => {
                if (val !== undefined && val !== null && val !== 'undefined' && val !== '') {
                    formData.append(key, val as string | Blob)
                }
            }

            // Related IDs - Sanitization (Avoid sending empty strings which can cause 400 errors)
            appendValid('receiving_warehouse', data.receiving_warehouse)

            if (data.preferred_supplier && data.preferred_supplier !== 'undefined') {
                formData.append('preferred_supplier', data.preferred_supplier)
            } else {
                formData.append('preferred_supplier', '') // Clear preferred supplier
            }

            formData.append('can_be_sold', data.can_be_sold ? 'true' : 'false')
            formData.append('has_bom', data.has_bom ? 'true' : 'false')
            // ADR-0238: lo compartido se define en la plantilla; una variante no lo envía.
            if (!data.parent_template) {
                formData.append('product_type', data.product_type)
                appendValid('category', data.category)
                appendValid('uom', data.uom)
                appendValid('sale_uom', data.sale_uom)
                appendValid('purchase_uom', data.purchase_uom)
                data.allowed_sale_uoms.forEach(id => formData.append('allowed_sale_uoms', id))
                SHARED_FLAGS.forEach((flag) => formData.append(flag, data[flag] ? 'true' : 'false'))
            }
            formData.append('has_variants', data.has_variants ? 'true' : 'false')
            if (data.parent_template) formData.append('parent_template', data.parent_template)
            if (data.attribute_values && data.attribute_values.length > 0) {
                data.attribute_values.forEach(v => formData.append('attribute_values', v))
            }
            if (!effectiveInitialData?.id && data.has_variants && data.new_variants.length > 0) {
                formData.append('new_variants', JSON.stringify(data.new_variants))
            }

            // BOMs - Always send if present (fixes persistence bug on PUT)
            if (data.boms && data.boms.length > 0) {
                formData.append('boms', JSON.stringify(data.boms))
            }
            const variantUpdates = variantUpdateRows(data.variant_edits)
            if (variantUpdates.length > 0) formData.append('variant_updates', JSON.stringify(variantUpdates))

            if (data.image instanceof File) {
                formData.append('image', data.image)
            } else if (imagePreview === null && effectiveInitialData?.image) {
                formData.append('image', '')
            }

            // saveProduct invalida PRODUCTS_KEYS.all (cubre listado, detalle, etc.)
            // y lanza markLocalMutation() para que el entity bus descarte el eco propio.
            // El toast de éxito lo emite el hook.
            const isCreating = !effectiveInitialData?.id
            const savedProduct = await saveProduct({ id: effectiveInitialData?.id ?? null, payload: formData })
            if (isCreating) {
                // The create is persisted; establish the submitted values as the clean baseline
                // before changing the drawer identity. Otherwise the global dirty guard can
                // interpret the create submission itself as unsaved follow-up edits.
                form.reset(data)
                let productToContinue = toProductInitialData(savedProduct)
                try {
                    productToContinue = toProductInitialData(await fetchProductById(savedProduct.id))
                } catch (error) {
                    console.warn("Product created, but refreshing its detail failed", error)
                    toast.warning("Producto creado", {
                        description: "No se pudo recargar la ficha. Puedes continuar y volver a intentarlo más tarde.",
                    })
                }
                setCreatedProduct(productToContinue)
                onCreated?.(productToContinue)
                setPostCreatePromptOpen(true)
            } else {
                onSuccess()
                onOpenChange(false)
            }
        } catch (error: unknown) {
            console.error("Error saving product", error)
            // Errores de precio con ruta (`pricing.adjustments.2.min_quantity`) van a su fila.
            const applied = applyApiFieldErrors(error, form.setError, { known: (path) => path.startsWith("pricing") || path === "barcodes" })
            // El servidor numera las variantes en el orden en que se enviaron; su precio llega bajo `pricing.`.
            const rejected = editedVariants(data.variant_edits).flatMap(({ key }, i) =>
                applyApiFieldErrors<ProductFormValues>(
                    error,
                    (path, detail) => form.setError(`variant_edits.${key}.${path.replace(/^pricing\./, "")}` as FieldPath<ProductFormValues>, detail),
                    { prefix: `variant_updates.${i}.` },
                ))
            const newVariants = Object.entries(errorEnvelope(error)?.details ?? {}).find(([path]) => path.startsWith("variants"))
            if (rejected.includes("receiving_warehouse") || rejected.includes("preferred_supplier")) {
                setActiveTab("logistics")
                toast.error("Revise la bodega y el proveedor de las variantes.")
            } else if (applied.includes("barcodes") || rejected.includes("barcodes")) {
                setActiveTab("logistics")
                // El mensaje general llega con el prefijo «barcodes:»; el del campo, no.
                toast.error(getFieldErrorMessage(error, "barcodes") ?? "Revise los códigos de barras.")
            } else if (rejected.includes("name") || newVariants) {
                setActiveTab("variants")
                toast.error(newVariants ? String(Array.isArray(newVariants[1]) ? newVariants[1][0] : newVariants[1]) : "Revise los nombres de las variantes.")
            } else if (applied.length > 0 || rejected.length > 0) {
                setActiveTab("pricing")
                toast.error("Revise los precios del producto.")
            } else {
                showApiError(error, "No se pudo guardar el producto.")
            }
        } finally {
            setLoading(false)
        }
    }

    const finalizeProductCreation = () => {
        setPostCreatePromptOpen(false)
        onSuccess()
        onOpenChange(false)
    }

    const { isDirty } = form.formState
    const convertible = !!effectiveInitialData?.id && !effectiveInitialData.has_variants && !effectiveInitialData.parent_template
        && effectiveInitialData.is_active !== false && can("inventory.add_product") && can("inventory.change_product")
    const requestConversion = () => {
        // La conversión trabaja con lo guardado y cierra esta ficha: lo que no se guardó se perdería.
        if (isDirty) toast.warning("Guarda los cambios de la ficha antes de crear variantes.")
        else setConverting(true)
    }
    // El producto sin valores es la única «variante»: el modal pide los suyos y lo pone en la primera fila.
    const conversionSource = useMemo(() => [{ ...effectiveInitialData, attribute_values_data: [] } as unknown as Product], [effectiveInitialData])
    const handleConvert = async (rows: SaveVariantRow[], templateName: string) => {
        if (!effectiveInitialData?.id) return
        const { template, created } = await convertToVariants({
            productId: effectiveInitialData.id,
            payload: { template_name: templateName, variants: rows.map(({ values, name }) => ({ values, ...(name ? { name } : {}) })) },
        })
        const openTemplate = () => modals?.openEntity("inventory.product", template)
        // Recién creado puede venir de un documento a medio llenar: ahí solo se ofrece abrir la plantilla.
        const stay = !!createdProduct
        toast.success("Producto convertido", {
            description: created.length > 0 ? `${created.length} ${created.length === 1 ? "variante nueva" : "variantes nuevas"}` : undefined,
            action: stay && modals ? { label: "Abrir plantilla", onClick: openTemplate } : undefined,
        })
        onSuccess()
        onOpenChange(false)
        if (!stay) openTemplate()
    }

    const makeTabs = (locked: boolean): EntityDrawerTab[] => [
        {
            value: "general",
            form: true,
            forceMount: true,
            label: "General",
            icon: Package,
            hasErrors: !!tabErrors['general'],
            content: (
                <FormStack level="sections">
                    <ProductBasicInfo
                        form={form}
                        isEditing={!!effectiveInitialData}
                        imagePreview={imagePreview}
                        setImagePreview={setImagePreview}
                        lockedType={lockedType}
                        onConvert={convertible && !locked ? requestConversion : undefined}
                    />
                </FormStack>
            ),
        },
        {
            value: "manufacturing",
            form: true,
            forceMount: true,
            label: "Fabricación",
            icon: Factory,
            hidden: !(productType === 'MANUFACTURABLE' || hasBom),
            hasErrors: !!tabErrors['manufacturing'],
            content: (
                <ProductManufacturingTab
                    form={form}
                    initialData={effectiveInitialData}
                    products={products as unknown as Product[]}
                    uoms={uoms as unknown as UoM[]}
                    variantMode={variantMode}
                    disabled={locked}
                />
            ),
        },
        {
            value: "logistics",
            form: true,
            forceMount: true,
            label: productType === 'SERVICE' ? "Unidades y códigos" : "Almacenamiento",
            icon: Truck,
            hidden: !['STORABLE', 'MANUFACTURABLE', 'SERVICE'].includes(productType),
            hasErrors: !!tabErrors['logistics'],
            content: (
                <ProductInventoryTab
                    form={form}
                    initialData={effectiveInitialData}
                    warehouses={warehouses}
                    uoms={uoms as unknown as UoM[]}
                    isEditing={!!effectiveInitialData}
                    disabled={locked}
                />
            ),
        },
        {
            // ADR-0215: las suscripciones del servicio; se editan en su propia ficha.
            // forceMount: el chunk y la lista cargan al abrir la ficha, no al entrar al tab.
            value: "subscriptions",
            forceMount: true,
            label: "Suscripciones",
            icon: CalendarClock,
            hidden: !showsSubscriptions,
            content: showsSubscriptions && effectiveInitialData?.id ? (
                <Suspense fallback={<SkeletonShell isLoading ariaLabel="Cargando suscripciones" />}>
                    <ProductSubscriptionsPanel productId={effectiveInitialData.id} />
                </Suspense>
            ) : null,
        },
        {
            value: "pricing",
            form: true,
            forceMount: true,
            label: "Precios",
            icon: DollarSign,
            hidden: !canBeSold,
            hasErrors: !!tabErrors['pricing'],
            content: (
                <FormStack level="sections">
{effectiveInitialData?.parent_template ? (
                        <p className="text-sm text-muted-foreground">
                            El precio de una variante (hereda, propio o recargo) se edita en la plantilla, en la pestaña Precios.
                        </p>
                    ) : (
                    <ProductPriceEditor
                        control={form.control}
                        uoms={(uoms as unknown as UoM[]).map((u) => ({ ...u, ratio: Number(u.ratio) }))}
                        productUomId={Number(form.watch('uom')) || null}
                        inherited={inheritedAdjustments(effectiveInitialData?.pricing)}
                    />
                    )}
                    {hasVariants && effectiveInitialData?.id && !effectiveInitialData.parent_template && (
                        <VariantPricesSection control={form.control} templateId={effectiveInitialData.id} disabled={locked} />
                    )}
                </FormStack>
            ),
        },
        {
            value: "variants",
            form: true,
            forceMount: true,
            label: "Variantes",
            icon: Layers,
            hidden: !hasVariants || variantMode,
            hasErrors: !!tabErrors['variants'],
            content: (
                <ProductVariantsTab
                    key={variantsRefreshKey}
                    form={form}
                    initialData={effectiveInitialData}
                    onTabChange={(tab: string) => setActiveTab(tab)}
                    onEditVariant={(v) => {
                        window.open(documentHref({ label: 'inventory.product', id: v.id }), '_blank');
                    }}
                />
            ),
        },
    ]

    const analyticsAction = effectiveInitialData?.id && !recordPending
        ? [{ id: "analytics", label: "Análisis del producto", icon: ChartColumn, onClick: () => setInsightsOpen(true) }]
        : []

    return (
        <Form {...form}>
            <EntityDrawer
                archetype="master"
                label="inventory.product"
                size="master"
                record={effectiveInitialData}
                recordPending={recordPending}
                open={open}
                // Unsaved changes: the shared dialog of GlobalModalProvider (Guardar / Descartar / Seguir editando)
                onOpenChange={(newOpen) => {
                    if (!newOpen && modals) modals.runGuarded(() => onOpenChange(false))
                    else onOpenChange(newOpen)
                }}
                actions={analyticsAction}
                isLoading={isFetchingInitialData}
                form={{ id: formId, pending: loading || form.formState.isSubmitting, submitLabel: effectiveInitialData ? "Guardar Cambios" : "Crear Producto" }}
                identityOptions={{ overrideSubtitle: effectiveInitialData ? form.watch("name") : "" }}
            >
                {(ctx) => (
                    <EntityDrawer.Tabs
                        activeTab={activeTab}
                        onTabChange={setActiveTab}
                        tabs={makeTabs(ctx.readOnly || recordPending)}
                    />
                )}
            </EntityDrawer>
            {/* The footer submits this form by id; the fields live in several tabs, so it holds none. */}
            {/* Portaled: the drawer can be opened from a selector inside another <form>. */}
            {open && typeof document !== "undefined" && createPortal(<form id={formId} onSubmit={form.handleSubmit(onSubmit, onSubmitError)} />, document.body)}

            <BaseModal
                asDialog
                open={postCreatePromptOpen}
                onOpenChange={(nextOpen) => {
                    if (nextOpen) setPostCreatePromptOpen(true)
                    else setPostCreatePromptOpen(false)
                }}
                size="sm"
                icon={Info}
                title="Producto creado"
                description="El producto ya está guardado."
                footer={(
                    <div className="flex w-full justify-end gap-2">
                        <Button type="button" variant="outline" onClick={finalizeProductCreation}>
                            Finalizar
                        </Button>
                        <Button type="button" onClick={() => setPostCreatePromptOpen(false)}>
                            Seguir editando
                        </Button>
                    </div>
                )}
            >
                <p className="px-1 py-4 text-sm leading-relaxed text-muted-foreground">
                    Las reglas de precio y las LdM son opcionales. Puedes configurarlas ahora o más tarde.
                </p>
            </BaseModal>

            {convertible && (
                <VariantSetModal
                    converting
                    open={converting}
                    onOpenChange={setConverting}
                    templateName={effectiveInitialData?.name ?? ""}
                    variants={conversionSource}
                    onSave={handleConvert}
                />
            )}

            {/* Análisis de producto (modal) */}
            <ProductAnalyticsModal
                productId={effectiveInitialData?.id ?? null}
                productName={effectiveInitialData?.name ?? null}
                open={insightsOpen}
                onOpenChange={setInsightsOpen}
            />
        </Form>
    )
}

"use client"
import { useMemo } from "react"
import { FormField } from "@/components/ui/form"
import {Package, Warehouse} from "lucide-react"
import { type UseFormReturn } from "react-hook-form"
import { type ProductFormValues } from "./schema"
import { ProductBarcodesPanel } from "./ProductBarcodesPanel"
import { VariantBarcodesSection } from "./VariantBarcodesSection"
import { VariantSharedPanel } from "./VariantSharedPanel"
import { FormStack, LabeledSwitch, MultiSelectTagInput, Section, fadeInClass } from "@/components/shared"
import { UoMSelector, WarehouseSelector, AdvancedContactSelector } from "@/components/selectors"
import { cn } from "@/lib/utils"
import { frozenFieldsOf } from "@/lib/edit-policy"
import { type Product, type UoM } from "@/types/entities"
import { type ProductInitialData } from "@/types/forms"

interface ProductInventoryTabProps {
    form: UseFormReturn<ProductFormValues>
    initialData?: ProductInitialData | (Partial<Product> & { qty_reserved?: number })
    warehouses?: { id: number, name: string }[]
    uoms?: UoM[]
    isEditing?: boolean
    disabled?: boolean
}

export function ProductInventoryTab({ form, initialData, uoms = [], isEditing, disabled }: ProductInventoryTabProps) {
    const productType = form.watch("product_type")
    const isService = productType === 'SERVICE'
    const hasVariants = form.watch("has_variants")
    const canBeSold = form.watch("can_be_sold")
    const canBePurchased = form.watch("can_be_purchased")
    const trackInventory = form.watch("track_inventory")
    const stockUomId = form.watch("uom")
    const purchaseUomProduct = useMemo(() => ({
        id: 0,
        name: "",
        uom: stockUomId ? Number(stockUomId) : undefined,
        allowed_sale_uoms: []
    }), [stockUomId])

    const isMfg = productType === 'MANUFACTURABLE'

    // Determine if switch is disabled based on requirements
    // ADR-0215: un Bien puede no llevar stock (el antiguo consumible); el switch lo decide
    // mientras el campo no esté congelado por uso.
    const templateId = Number(form.watch("parent_template")) || null
    const isVariant = templateId !== null
    const isSwitchDisabled = isVariant || productType !== 'STORABLE' || frozenFieldsOf(initialData).has('track_inventory')

    const showControlSection = !isService && (Boolean(trackInventory) || productType === 'STORABLE')

    return (
        <div className={cn("space-y-10", fadeInClass({ duration: 500 }))}>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-x-8 gap-y-10 items-start">
                {/* Units Section */}
                <div className="col-span-1 md:col-span-2">
                    <FormStack>
                        <Section.Header title="Unidades y Conversión" icon={Package} />
                        <FormField
                            control={form.control}
                            name="uom"
                            render={({ field, fieldState }) => (
                                <UoMSelector
                                    label={isService ? "Unidad Base" : "Unidad de Stock (Base)"}
                                    variant="standalone"
                                    required
                                    value={field.value || ""}
                                    onChange={field.onChange}
                                    uoms={uoms}
                                    error={fieldState.error?.message}
                                    disabled={isEditing}
                                />
                            )}
                        />

                        {canBePurchased && !isService && (
                            <FormField
                                control={form.control}
                                name="purchase_uom"
                                render={({ field, fieldState }) => (
                                    <UoMSelector
                                        label="Unidad de Compra"
                                        variant="standalone"
                                        value={field.value || ""}
                                        onChange={field.onChange}
                                        uoms={uoms}
                                        product={purchaseUomProduct}
                                        context="purchase"
                                        error={fieldState.error?.message}
                                        disabled={isVariant || !stockUomId}
                                    />
                                )}
                            />
                        )}

                        {canBeSold && (
                            <FormField
                                control={form.control}
                                name="allowed_sale_uoms"
                                render={({ field, fieldState }) => {
                                    const stockUom = uoms.find(u => u.id.toString() === stockUomId?.toString());
                                    const stockCategoryId = stockUom?.category;
                                    const sortedUoms = [...uoms].sort((a, b) => a.name.localeCompare(b.name));

                                    const options = stockCategoryId
                                        ? sortedUoms.filter(u => u.category === stockCategoryId).map(u => ({
                                            label: u.id.toString() === stockUomId?.toString() ? `${u.name} (BASE)` : u.name,
                                            value: u.id.toString()
                                        }))
                                        : [];

                                    return (
                                        <MultiSelectTagInput
                                            label="Unidades de Venta Permitidas"
                                            options={options}
                                            value={field.value || []}
                                            onChange={field.onChange}
                                            error={fieldState.error?.message}
                                            disabled={isVariant || !stockCategoryId}
                                            placeholder={stockCategoryId ? "Seleccionar unidades..." : `Defina primero la ${isService ? "Unidad Base" : "Unidad de Stock"}`}
                                            hint="* Solo unidades de la misma categoría para conversiones precisas."
                                        />
                                    );
                                }}
                            />
                        )}
                        {templateId !== null && <VariantSharedPanel templateId={templateId} what="Las unidades y el seguimiento de inventario" />}
                    </FormStack>
                </div>

                {/* Inventory and supply controls are only applicable when stock tracking is enabled and not a service. */}
                {showControlSection && (
                    <div className="col-span-1 md:col-span-2">
                        <FormStack>
                            <Section.Header title="Control y Abastecimiento" icon={Warehouse} />
                            <FormField
                                control={form.control}
                                name="track_inventory"
                                render={({ field }) => (
                                    <FormStack>
                                        {!isMfg && (
                                            <LabeledSwitch
                                                label="Seguimiento de Inventario"
                                                description={field.value
                                                    ? "Controla existencias y movimientos de este bien."
                                                    : "Sin stock: se compra y se registra como gasto (insumos, artículos de oficina)."}
                                                checked={field.value}
                                                onCheckedChange={(val) => {
                                                    requestAnimationFrame(() => {
                                                        form.setValue("track_inventory", val, { shouldDirty: true, shouldValidate: false })
                                                    })
                                                }}
                                                disabled={isSwitchDisabled}
                                                color="info"
                                                icon={<Warehouse className="h-4 w-4 transition-colors" />}
                                                className="h-full"
                                            />
                                        )}

                                        {Boolean(trackInventory) && (
                                        <div className={fadeInClass({ from: "top", duration: 400 })}>
                                            <FormStack>
                                                <FormField
                                                    control={form.control}
                                                    name="receiving_warehouse"
                                                    render={({ field: whField, fieldState }) => (
                                                        <WarehouseSelector
                                                            label="Bodega de Recepción"
                                                            value={whField.value}
                                                            onChange={whField.onChange}
                                                            error={fieldState.error?.message}
                                                        />
                                                    )}
                                                />

                                                <FormField
                                                    control={form.control}
                                                    name="preferred_supplier"
                                                    render={({ field: supplierField, fieldState }) => (
                                                        <AdvancedContactSelector
                                                            label="Proveedor Preferencial"
                                                            value={supplierField.value || ""}
                                                            onChange={supplierField.onChange}
                                                            contactType="SUPPLIER"
                                                            placeholder="Buscar proveedor..."
                                                            error={fieldState.error?.message}
                                                        />
                                                    )}
                                                />

                                                {initialData && (
                                                    <div className="grid grid-cols-3 gap-1 shadow-inner overflow-hidden">
                                                        <div className="flex flex-col items-center bg-background/10 py-3 rounded-md border border">
                                                            <span className="text-4xs font-bold uppercase tracking-tight text-muted-foreground mb-1">A Mano</span>
                                                            <span className="text-lg font-mono font-black">{initialData.current_stock || 0}</span>
                                                        </div>
                                                        <div className="flex flex-col items-center bg-warning/5 py-3 rounded-md border border-warning/20">
                                                            <span className="text-4xs font-bold uppercase tracking-tight text-warning-text/80 mb-1">Reservado</span>
                                                            <span className="text-lg font-mono font-black text-warning-text">{initialData.qty_reserved || 0}</span>
                                                        </div>
                                                        <div className="flex flex-col items-center bg-success/5 py-3 rounded-md border border-success/20">
                                                            <span className="text-4xs font-bold uppercase tracking-tight text-success-text mb-1">Disponible</span>
                                                            <span className="text-lg font-mono font-black text-success-text">{initialData.qty_available || 0}</span>
                                                        </div>
                                                    </div>
                                                )}
                                            </FormStack>
                                        </div>
                                        )}
                                    </FormStack>
                                )}
                            />
                        </FormStack>
                    </div>
                )}

                {/* ADR-0221: en una plantilla los códigos van en cada variante; los que ya tenga se pueden quitar. */}
                <div className={cn("col-span-1", showControlSection ? "md:col-span-4" : "md:col-span-2")}>
                    <FormStack level="sections">
                        {(!hasVariants || form.watch("barcodes").length > 0) && <ProductBarcodesPanel />}
                        {hasVariants && (initialData?.id ? (
                            <VariantBarcodesSection control={form.control} templateId={initialData.id} disabled={disabled} />
                        ) : (
                            <p className="text-sm text-muted-foreground">Los códigos de barras se registran en cada variante, después de guardar el producto.</p>
                        ))}
                    </FormStack>
                </div>
            </div>
        </div>
    )
}

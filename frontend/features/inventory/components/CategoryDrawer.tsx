"use client"

import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Calculator, FolderTree, Library } from "lucide-react"
import { LabeledInput, LabeledSwitch, Section, fadeInClass, FormStack } from "@/components/shared"
import { AccountSelector, CategorySelector } from "@/components/selectors"
import { Form, FormField } from "@/components/ui/form"
import { EntityDrawer, useRecordActions } from "@/features/_shared"
import { useInitializeDrawerForm } from "@/hooks/useInitializeDrawerForm"
import { showApiError } from "@/lib/errors"
import { cn } from "@/lib/utils"
import { type ProductCategory } from "@/types/entities"
import { categoryActions } from "../categoryActions"
import { useCategoryMutations } from "../hooks/useCategoryMutations"
import { useCategoryRecordActions } from "../hooks/useCategoryRecordActions"
import { RichIconSelector } from "./category/RichIconSelector"
import { CATEGORY_FORM_FIELDS, categorySchema, type CategoryFormValues } from "./category/schema"

const EMPTY: CategoryFormValues = {
    name: "",
    prefix: "",
    icon: "Package",
    parent: "none",
    has_custom_accounting: false,
    asset_account: undefined,
    income_account: undefined,
    expense_account: undefined,
}

/** A relation as id or nested object → the selector's string value ("none" when empty). */
function refValue(value: unknown): string {
    if (typeof value === "object" && value !== null && "id" in value) return value.id != null ? String(value.id) : "none"
    return value != null && value !== "" ? String(value) : "none"
}

function toFormValues(data: ProductCategory): CategoryFormValues {
    return {
        name: data.name ?? "",
        prefix: data.prefix ?? "",
        icon: data.icon || "Package",
        parent: refValue(data.parent),
        has_custom_accounting: !!(data.asset_account || data.income_account || data.expense_account),
        asset_account: refValue(data.asset_account),
        income_account: refValue(data.income_account),
        expense_account: refValue(data.expense_account),
    }
}

/** "none" / "__none__" / empty → null. */
function refOrNull(value: string | null | undefined): string | null {
    return value && value !== "none" && value !== "__none__" ? value : null
}

interface CategoryDrawerProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    initialData?: ProductCategory
    /** The detail is still loading (ADR-0170): the form stays disabled. */
    recordPending?: boolean
    onSuccess?: (category: ProductCategory) => void
}

/** Categoría de productos — arquetipo catálogo (ADR-0170). */
export function CategoryDrawer({ open, onOpenChange, initialData, recordPending = false, onSuccess }: CategoryDrawerProps) {
    const { saveCategory } = useCategoryMutations()
    const [saving, setSaving] = useState(false)

    const form = useForm<CategoryFormValues>({
        resolver: zodResolver(categorySchema),
        defaultValues: initialData ? toFormValues(initialData) : EMPTY,
    })
    useInitializeDrawerForm({ form, open, initialData, recordPending, mapData: toFormValues, defaultValues: () => EMPTY })

    // Record actions: same definition, confirmation and permission as the row (ADR-0171).
    const recordActions = useCategoryRecordActions()
    const { forDrawer } = useRecordActions(categoryActions, recordActions.ctx, "inventory.category")
    const record = initialData?.id != null
        ? { id: initialData.id, name: initialData.name ?? "", is_active: initialData.is_active !== false }
        : null

    async function onSubmit(data: CategoryFormValues) {
        setSaving(true)
        try {
            const payload = {
                ...data,
                parent: refOrNull(data.parent),
                asset_account: data.has_custom_accounting ? refOrNull(data.asset_account) : null,
                income_account: data.has_custom_accounting ? refOrNull(data.income_account) : null,
                expense_account: data.has_custom_accounting ? refOrNull(data.expense_account) : null,
            }
            // saveCategory invalida la lista y el detalle; toast + markLocalMutation a cargo del hook.
            const response = await saveCategory({ id: initialData?.id ?? null, payload })
            form.reset()
            onOpenChange(false)
            onSuccess?.(response)
        } catch (error: unknown) {
            showApiError(error, "Error al guardar la categoría")
        } finally {
            setSaving(false)
        }
    }

    return (
        <>
            <EntityDrawer
                archetype="catalog"
                size="medium"
                label="inventory.category"
                auditType="category"
                record={initialData}
                recordPending={recordPending}
                open={open}
                onOpenChange={onOpenChange}
                actions={forDrawer(record)}
                form={{ id: "category-form", pending: saving, fields: [...CATEGORY_FORM_FIELDS] }}
            >
                <Form {...form}>
                    <form id="category-form" onSubmit={form.handleSubmit(onSubmit)}><FormStack level="sections">

                        <Section title="General">
                        <FormStack>
                            <FormField
                                control={form.control}
                                name="name"
                                render={({ field, fieldState }) => (
                                    <LabeledInput
                                        label="Nombre de Categoría"
                                        required
                                        placeholder="Ej: Insumos de Impresión"
                                        error={fieldState.error?.message}
                                        {...field}
                                    />
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="prefix"
                                render={({ field, fieldState }) => (
                                    <LabeledInput
                                        label="Siglas"
                                        placeholder="Ej: IMP"
                                        error={fieldState.error?.message}
                                        {...field}
                                        value={field.value || ""}
                                    />
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="icon"
                                render={({ field, fieldState }) => (
                                    <RichIconSelector
                                        label="Icono Visual"
                                        required
                                        value={field.value || "Package"}
                                        onChange={field.onChange}
                                        error={fieldState.error?.message}
                                    />
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="parent"
                                render={({ field, fieldState }) => (
                                    <CategorySelector
                                        label="Categoría Superior"
                                        icon={<FolderTree className="h-4 w-4" />}
                                        value={field.value}
                                        onChange={field.onChange}
                                        error={fieldState.error?.message}
                                        placeholder="Sin padre"
                                        showPlusButton={false}
                                        excludeId={initialData?.id}
                                        allowNone={true}
                                        noneLabel="Raíz (Sin padre)"
                                    />
                                )}
                            />
                        </FormStack>
                        </Section>

                        <FormStack>
                            <Section.Header title="Cuentas Contables por Defecto" icon={Library} />

                            <FormField
                                control={form.control}
                                name="has_custom_accounting"
                                render={({ field }) => (
                                    <LabeledSwitch
                                        label="Mapeo Contable Personalizado"
                                        description={field.value ? "Cuentas específicas para esta categoría." : "Usar configuración contable global."}
                                        checked={!!field.value}
                                        onCheckedChange={field.onChange}
                                        icon={<Calculator className={cn("h-4 w-4 transition-colors", field.value ? "text-primary" : "text-muted-foreground/30")} />}
                                        className={cn(field.value ? "bg-primary/5 border-primary/20 shadow-card" : "border-dashed")}
                                    />
                                )}
                            />

                            {form.watch("has_custom_accounting") && (
                                <div className={fadeInClass({ from: "top", duration: 300 })}>
                                    <FormStack>
                                    <FormField
                                        control={form.control}
                                        name="asset_account"
                                        render={({ field, fieldState }) => (
                                            <AccountSelector
                                                label="Activo (Inventario)"
                                                value={field.value}
                                                onChange={field.onChange}
                                                accountType="ASSET"
                                                placeholder="Cuenta de activo..."
                                                error={fieldState.error?.message}
                                            />
                                        )}
                                    />
                                    <FormField
                                        control={form.control}
                                        name="income_account"
                                        render={({ field, fieldState }) => (
                                            <AccountSelector
                                                label="Ingresos (Ventas)"
                                                value={field.value}
                                                onChange={field.onChange}
                                                accountType="INCOME"
                                                placeholder="Cuenta de ingreso..."
                                                error={fieldState.error?.message}
                                            />
                                        )}
                                    />
                                    <FormField
                                        control={form.control}
                                        name="expense_account"
                                        render={({ field, fieldState }) => (
                                            <AccountSelector
                                                label="Gastos (Costo)"
                                                value={field.value}
                                                onChange={field.onChange}
                                                accountType="EXPENSE"
                                                placeholder="Cuenta de gasto..."
                                                error={fieldState.error?.message}
                                            />
                                        )}
                                    />
                                    </FormStack>
                                </div>
                            )}
                        </FormStack>

                                        </FormStack></form>
                </Form>
            </EntityDrawer>
            {recordActions.dialogs}
        </>
    )
}

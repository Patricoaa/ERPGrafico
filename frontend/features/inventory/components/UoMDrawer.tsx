 
"use client"

import { showApiError } from "@/lib/errors"
import { FROZEN_FIELD_HINT, frozenFieldsOf } from "@/lib/edit-policy"
import { useState } from "react"
import { useInitializeDrawerForm } from "@/hooks/useInitializeDrawerForm"
import { useForm, type Resolver } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { LabeledInput, LabeledContainer, Section, SelectorTrigger, fadeInClass, FormStack, FormGrid } from "@/components/shared"
import {
    Form,
    FormField,
} from "@/components/ui/form"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from "@/components/ui/tooltip"
import { ChevronDown, Search, Check, Plus } from "lucide-react"
import { useUoMs, type UoM } from "@/features/inventory/hooks/useUoMs"
import { UoMCategoryDrawer, type UoMCategory } from "./UoMCategoryDrawer"
import { cn } from "@/lib/utils"
import { EntityDrawer, useRecordActions } from "@/features/_shared"
import { useUoMRecordActions } from "../hooks/useUoMRecordActions"
import { uomActions } from "../uomActions"

const uomSchema = z.object({
    name: z.string().min(1, "El nombre es requerido"),
    name_singular: z.string().optional().default(""),
    name_plural: z.string().optional().default(""),
    abbreviation: z.string().optional().default(""),
    category: z.number({ message: "La categoría es requerida" }).min(1, "La categoría es requerida"),
    uom_type: z.enum(["REFERENCE", "BIGGER", "SMALLER"], { message: "El tipo es requerido" }),
    ratio: z.coerce.number().min(0.00001, "El ratio debe ser mayor a 0").optional(),
})

type UoMFormValues = z.infer<typeof uomSchema>

const UOM_FORM_FIELDS = ["name", "name_singular", "name_plural", "abbreviation", "category", "uom_type", "ratio"] as const satisfies readonly (keyof UoMFormValues)[]

interface UoMDrawerProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    initialData?: Partial<UoM>
    /** The detail is still loading (ADR-0170): the form stays disabled. */
    recordPending?: boolean
    /** Creation from a selector limited to one category: preset and not editable. */
    lockedCategoryId?: number
    onSuccess?: (uom: UoM) => void
}

/** Unidad de medida — arquetipo catálogo (ADR-0170). */
export function UoMDrawer({ open, onOpenChange, initialData, recordPending = false, lockedCategoryId, onSuccess }: UoMDrawerProps) {
    const [isCreateCategoryOpen, setIsCreateCategoryOpen] = useState(false)
    const frozen = frozenFieldsOf(initialData)

    const { categories, isLoading: isCategoriesLoading, saveUoM, isSaving, refetch } = useUoMs()
    const isFetchingInitialData = open && isCategoriesLoading

    const form = useForm<UoMFormValues>({
        resolver: zodResolver(uomSchema) as unknown as Resolver<UoMFormValues>,
        defaultValues: {
            name: "",
            name_singular: "",
            name_plural: "",
            abbreviation: "",
            category: undefined,
            uom_type: undefined,
            ratio: undefined,
        },
    })

    useInitializeDrawerForm({
        form,
        open,
        initialData,
        recordPending,
        mapData: (data) => ({
            name: data.name || "",
            name_singular: data.name_singular || "",
            name_plural: data.name_plural || "",
            abbreviation: data.abbreviation || "",
            category: data.category,
            uom_type: data.uom_type,
            ratio: data.ratio ? parseFloat(data.ratio) : undefined,
        }),
        defaultValues: () => ({
            name: "",
            name_singular: "",
            name_plural: "",
            abbreviation: "",
            category: lockedCategoryId,
            uom_type: undefined,
            ratio: undefined,
        }),
    })

    async function onSubmit(data: UoMFormValues) {
        try {
            const saved = await saveUoM({
                id: initialData?.id,
                ...data,
                ratio: data.uom_type === 'REFERENCE' ? '1.0' : String(data.ratio)
            })
            form.reset()
            onOpenChange(false)
            onSuccess?.(saved)
        } catch (error: unknown) {
            console.error("Error saving UoM:", error)
            showApiError(error, "Error al guardar la unidad de medida")
        }
    }

    const handleCategoryCreated = (category?: UoMCategory) => {
        setIsCreateCategoryOpen(false)
        if (category) {
            refetch()
            form.setValue("category", category.id)
        }
    }

    const watchType = form.watch("uom_type")

    // Record actions: same definition, confirmation and permission as the row (ADR-0171).
    const recordActions = useUoMRecordActions()
    const { forDrawer } = useRecordActions(uomActions, recordActions.ctx, "inventory.uom")
    const record = initialData?.id != null
        ? { id: initialData.id, name: initialData.name ?? "", is_active: initialData.is_active !== false }
        : null

    return (
        <>
            <EntityDrawer
                archetype="catalog"
                size="simple"
                label="inventory.uom"
                record={initialData}
                recordPending={recordPending}
                open={open}
                onOpenChange={onOpenChange}
                isLoading={isFetchingInitialData}
                actions={forDrawer(record)}
                form={{ id: "uom-form", pending: isSaving, fields: [...UOM_FORM_FIELDS] }}
            >
                <Form {...form}>
                    <form
                        id="uom-form"
                        onSubmit={(e) => {
                            // Opened from a selector inside another form: React bubbles the submit through the portal.
                            e.stopPropagation()
                            void form.handleSubmit(onSubmit)(e)
                        }}
                    >
                        <Section title="General">
                                    <FormStack level="sections">
                                        <FormField
                                            control={form.control}
                                            name="name"
                                            render={({ field, fieldState }) => (
                                                <LabeledInput
                                                    label="Nombre de Unidad"
                                                    required
                                                    placeholder="Ej: Kilogramo, Metro, Litro"
                                                    error={fieldState.error?.message}
                                                    {...field}
                                                />
                                            )}
                                        />

                                        <FormGrid>
                                            <FormGrid.Item span={2}><FormField
                                                control={form.control}
                                                name="name_singular"
                                                render={({ field, fieldState }) => (
                                                    <LabeledInput
                                                        label="Singular"
                                                        placeholder="Ej: Kilogramo"
                                                        error={fieldState.error?.message}
                                                        {...field}
                                                        value={field.value ?? ""}
                                                    />
                                                )}
                                            /></FormGrid.Item>
                                            <FormGrid.Item span={2}><FormField
                                                control={form.control}
                                                name="name_plural"
                                                render={({ field, fieldState }) => (
                                                    <LabeledInput
                                                        label="Plural"
                                                        placeholder="Ej: Kilogramos"
                                                        error={fieldState.error?.message}
                                                        {...field}
                                                        value={field.value ?? ""}
                                                    />
                                                )}
                                            /></FormGrid.Item>
                                            <FormGrid.Item><FormField
                                                control={form.control}
                                                name="abbreviation"
                                                render={({ field, fieldState }) => (
                                                    <LabeledInput
                                                        label="Abreviación"
                                                        placeholder="Ej: kg"
                                                        error={fieldState.error?.message}
                                                        {...field}
                                                        value={field.value ?? ""}
                                                    />
                                                )}
                                            /></FormGrid.Item>
                                        </FormGrid>

                                        <FormField
                                            control={form.control}
                                            name="category"
                                            render={({ field, fieldState }) => (
                                                <LabeledContainer
                                                    label="Categoría"
                                                    required
                                                    error={fieldState.error?.message}
                                                    suffix={<ChevronDown className="h-4 w-4 opacity-50" />}
                                                >
                                                    <Popover>
                                                        <PopoverTrigger asChild>
                                                            <SelectorTrigger
                                                                hasValue={!!field.value}
                                                                disabled={frozen.has("category") || lockedCategoryId !== undefined}
                                                                placeholder="Seleccionar..."
                                                                showChevron={false}
                                                                className="h-6! py-0 px-3"
                                                            >
                                                                <span className="text-sm">
                                                                    {categories?.find(cat => cat.id === field.value)?.name}
                                                                </span>
                                                            </SelectorTrigger>
                                                        </PopoverTrigger>
                                                        <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0">
                                                            <div className="p-2">
                                                                <div className="flex items-center gap-2 mb-2">
                                                                    <div className="flex-1 flex items-center px-3 border rounded-md bg-background">
                                                                        <Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
                                                                        <input
                                                                            className="flex h-control-md w-full rounded-md bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground"
                                                                            placeholder="Buscar categoría..."
                                                                            onChange={(e) => {
                                                                                const val = e.target.value.toLowerCase()
                                                                                const items = document.querySelectorAll('.category-item')
                                                                                items.forEach((el) => {
                                                                                    if (el.textContent?.toLowerCase().includes(val)) {
                                                                                        (el as HTMLElement).style.display = 'flex'
                                                                                    } else {
                                                                                        (el as HTMLElement).style.display = 'none'
                                                                                    }
                                                                                })
                                                                            }}
                                                                        />
                                                                    </div>
                                                                    <TooltipProvider>
                                                                        <Tooltip>
                                                                            <TooltipTrigger asChild>
                                                                                <Button
                                                                                    type="button"
                                                                                    variant="outline"
                                                                                    size="icon"
                                                                                    className="h-control-md w-9 shrink-0 border-dashed border-primary/50 text-primary hover:bg-primary/10 hover:border-primary transition-colors"
                                                                                    onClick={() => {
                                                                                        document.body.click()
                                                                                        setIsCreateCategoryOpen(true)
                                                                                    }}
                                                                                >
                                                                                    <Plus className="h-4 w-4" />
                                                                                </Button>
                                                                            </TooltipTrigger>
                                                                            <TooltipContent>
                                                                                <p>Crear nueva categoría</p>
                                                                            </TooltipContent>
                                                                        </Tooltip>
                                                                    </TooltipProvider>
                                                                </div>
                                                                {/* typography-allow: meta - popover content max-height */}
                                                                <div className="max-h-[200px] overflow-y-auto"><FormStack>
                                                                    {categories?.map((cat) => (
                                                                        <div
                                                                            key={cat.id}
                                                                            className={cn(
                                                                                "category-item relative flex cursor-pointer select-none items-center rounded-sm px-2 py-2 text-sm outline-none hover:bg-accent hover:text-accent-foreground",
                                                                                field.value === cat.id && "bg-accent"
                                                                            )}
                                                                            onClick={() => {
                                                                                field.onChange(cat.id)
                                                                                document.body.click()
                                                                            }}
                                                                        >
                                                                            <span>{cat.name}</span>
                                                                            {field.value === cat.id && (
                                                                                <Check className="ml-auto h-4 w-4 opacity-100" />
                                                                            )}
                                                                        </div>
                                                                    ))}
                                                                </FormStack></div>
                                                            </div>
                                                        </PopoverContent>
                                                    </Popover>
                                                </LabeledContainer>
                                            )}
                                        />

                                        <FormField
                                            control={form.control}
                                            name="uom_type"
                                            render={({ field, fieldState }) => (
                                                <LabeledContainer
                                                    label="Tipo de Unidad"
                                                    required
                                                    error={fieldState.error?.message}
                                                    suffix={<ChevronDown className="h-4 w-4 opacity-50" />}
                                                >
                                                    <Popover>
                                                        <PopoverTrigger asChild>
                                                            <SelectorTrigger
                                                                hasValue={!!field.value}
                                                                disabled={frozen.has("uom_type")}
                                                                placeholder="Seleccionar..."
                                                                showChevron={false}
                                                                className="h-6! py-0 px-3"
                                                            >
                                                                <span className="text-sm">
                                                                    {field.value === 'REFERENCE' ? 'Referencia (Base)' :
                                                                        field.value === 'BIGGER' ? 'Más Grande que base' :
                                                                            field.value === 'SMALLER' ? 'Más Pequeña que base' : null}
                                                                </span>
                                                            </SelectorTrigger>
                                                        </PopoverTrigger>
                                                        <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0">
                                                            <div className="p-2">
                                                                {/* typography-allow: meta - popover content max-height */}
                                                                <div className="max-h-[200px] overflow-y-auto"><FormStack>
                                                                    {[
                                                                        { value: 'REFERENCE', label: 'Referencia (Base de la categoría)' },
                                                                        { value: 'BIGGER', label: 'Más Grande que la base' },
                                                                        { value: 'SMALLER', label: 'Más Pequeña que la base' }
                                                                    ].map((opt) => (
                                                                        <div
                                                                            key={opt.value}
                                                                            className={cn(
                                                                                "type-item relative flex cursor-pointer select-none items-center rounded-sm px-2 py-2 text-sm outline-none hover:bg-accent hover:text-accent-foreground",
                                                                                field.value === opt.value && "bg-accent"
                                                                            )}
                                                                            onClick={() => {
                                                                                field.onChange(opt.value)
                                                                                document.body.click()
                                                                            }}
                                                                        >
                                                                            <span>{opt.label}</span>
                                                                            {field.value === opt.value && (
                                                                                <Check className="ml-auto h-4 w-4 opacity-100" />
                                                                            )}
                                                                        </div>
                                                                    ))}
                                                                </FormStack></div>
                                                            </div>
                                                        </PopoverContent>
                                                    </Popover>
                                                </LabeledContainer>
                                            )}
                                        />

                                        {watchType && watchType !== 'REFERENCE' && (
                                            <div className={fadeInClass({ zoom: true, duration: 300 })}>
                                                <FormField
                                                    control={form.control}
                                                    name="ratio"
                                                    render={({ field, fieldState }) => (
                                                        <LabeledInput
                                                            label="Ratio de Conversión"
                                                            required
                                                            type="number"
                                                            step="0.00001"
                                                            error={fieldState.error?.message}
                                                            className="text-sm"
                                                            hint={frozen.has("ratio") ? FROZEN_FIELD_HINT : watchType === 'BIGGER'
                                                                ? 'Cuántas unidades base equivalen a esta unidad'
                                                                : 'Cuántas unidades de estas equivalen a la unidad base'}
                                                            {...field}
                                                            value={field.value ?? ""}
                                                            disabled={frozen.has("ratio")}
                                                        />
                                                    )}
                                                />
                                            </div>
                                        )}
                                    </FormStack>
                        </Section>
                    </form>
                </Form>
            </EntityDrawer>
            {recordActions.dialogs}


            {isCreateCategoryOpen && (
                <UoMCategoryDrawer
                    open={isCreateCategoryOpen}
                    onOpenChange={setIsCreateCategoryOpen}
                    onSuccess={handleCategoryCreated}
                />
            )}
        </>
    )
}

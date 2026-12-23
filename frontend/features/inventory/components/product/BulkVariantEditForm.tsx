"use client"

import { useState, useSyncExternalStore, lazy, Suspense } from "react"
import { createPortal } from "react-dom"
import { type Product } from "@/types/entities"
import { useForm, type Resolver, type UseFormReturn } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Form } from "@/components/ui/form"
import { Button } from "@/components/ui/button"
import { TabBar, TabBarContent, fadeInClass } from "@/components/shared"
import { FormStack, LabeledSwitch, SkeletonShell } from "@/components/shared"
import { Factory, PlusCircle, DollarSign, Users } from "lucide-react"
import { Chip } from "@/components/shared"
import { cn } from "@/lib/utils"
import { applyApiFieldErrors, showApiError } from "@/lib/errors"
import { toast } from "sonner"
import type { ProductMinimal } from "@/features/production"
import { bulkVariantUpdates } from "./variantPricing"
import { CopyBomPanel } from "./CopyBomPanel"
import { VariantPriceBaseSection } from "./VariantPriceBaseSection"
import { variantBulkEditSchema, type VariantBulkEditValues } from "./schema"
import { useUoMs } from "../../hooks/useUoMs"
import { useProductMutations } from "../../hooks/useProductMutations"

// Carga bajo demanda: evita un import en ejecución contra el orden de features (ADR-0180).
const BOMDrawer = lazy(() =>
    import("@/features/production").then((m) => ({ default: m.BOMDrawer })),
)

const noopSubscribe = () => () => {}

interface BulkVariantEditFormProps {
  selectedVariants: Product[]
  templateData?: Product
  availableVariants?: Product[]
  onSaved: (updatedVariants: Product[]) => void
  onCancel: () => void
}

export function BulkVariantEditForm({
  selectedVariants,
  templateData,
  availableVariants = [],
  onSaved,
}: BulkVariantEditFormProps) {
  // Portal del <form> oculto: solo en el cliente (sin setState en un effect).
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false)
  const { isLoading: isUoMsLoading } = useUoMs()
    const { updateProduct } = useProductMutations()
  const [activeTab, setActiveTab] = useState<string>('precios')
  const [bomModalOpen, setBomModalOpen] = useState(false)

  const form: UseFormReturn<VariantBulkEditValues> = useForm<VariantBulkEditValues>({
    resolver: zodResolver(variantBulkEditSchema) as unknown as Resolver<VariantBulkEditValues>,
    defaultValues: { base: null },
  })

  // uoms vienen de useUoMs (TanStack Query, reactivos y cacheados 1h).

  const onSubmit = async (data: VariantBulkEditValues) => {
    if (!templateData?.id) {
      toast.error("No se puede guardar: producto padre no disponible")
      return
    }
    if (data.base === null) {
      toast.info("No se seleccionaron cambios.")
      return
    }
    try {
      // ADR-0163: `variant_updates` lleva solo `id` + `pricing` por variante.
      await updateProduct({
        id: templateData.id,
        payload: { variant_updates: bulkVariantUpdates(selectedVariants, data.base) },
      })
      toast.success(`${selectedVariants.length} variantes actualizadas.`)
      onSaved(selectedVariants)
    } catch (e) {
      // Los errores llegan por variante (`variant_updates.{i}.pricing.base.gross`); el campo es el mismo.
      const failed = selectedVariants.filter((_, i) =>
        applyApiFieldErrors(e, form.setError, { prefix: `variant_updates.${i}.pricing.` }).length > 0)
      if (failed.length > 0) {
        toast.error(`Revise el precio de: ${failed.map((v) => v.variant_display_name || v.name).join(", ")}`)
      } else {
        showApiError(e, "Error al actualizar variantes")
      }
    }
  }

  const handleNewBOMSuccess = () => {
    setBomModalOpen(false)
    const anchor = selectedVariants[0]
    toast.success(`LdM creada para ${anchor?.variant_display_name || anchor?.name || "la variante"}.`)
    onSaved(selectedVariants.map((v, i) => (i === 0 ? { ...v, has_active_bom: true, product_type: "MANUFACTURABLE" as Product["product_type"] } : v)))
  }

  const changingPrice = form.watch("base") !== null

  const variantsWithBOM = selectedVariants.filter(v => v.has_active_bom).length

  const anchorVariant: ProductMinimal = {
    id: selectedVariants[0]?.id,
    name: selectedVariants[0]?.variant_display_name || selectedVariants[0]?.name,
    code: selectedVariants[0]?.code,
    product_type: selectedVariants[0]?.product_type,
  }

  return (
    <>
    {mounted && createPortal(
      <form id="bulk-edit-form" onSubmit={(e) => { e.stopPropagation(); form.handleSubmit(onSubmit)(e) }} style={{ display: 'none' }} />,
      document.body
    )}
    <SkeletonShell isLoading={isUoMsLoading} ariaLabel="Cargando edición masiva">
    <div className={cn("surface-panel flex flex-col h-full shadow-card overflow-hidden", fadeInClass({ from: "right", distance: 4, duration: 300 }))}>
      <div className="px-5 pt-4 pb-1 bg-muted/5">
          <div className="flex items-center gap-2 mb-3">
            <Users className="h-3.5 w-3.5 text-primary" />
            <span className="text-2xs font-bold uppercase tracking-widest text-primary">
              {selectedVariants.length} variantes seleccionadas
            </span>
          </div>
        </div>
        <TabBar
          value={activeTab}
          onValueChange={setActiveTab}
          variant="underline"
          items={[
            { value: 'precios', label: 'Precios', icon: DollarSign },
            { value: 'ldm', label: 'LDM', icon: Factory, badge: variantsWithBOM > 0 ? `${variantsWithBOM}/${selectedVariants.length}` : undefined },
          ]}
          className="flex-1"
          contentClassName="flex flex-col p-0"
        >
          <div className="flex-1 overflow-y-auto p-6 scrollbar-thin">

        {/* ── Tab: Precios ─────────────────────────────────── */}
        <TabBarContent value="precios" className="mt-0">
          <Form {...form}>
            <FormStack>

              <LabeledSwitch
                label="Cambiar el precio"
                description={changingPrice ? "Se aplicará a todas las seleccionadas" : "Mantener el precio actual de cada variante"}
                checked={changingPrice}
                onCheckedChange={(on) => form.setValue("base", on ? { mode: "INHERIT", id: null } : null, { shouldDirty: true })}
              />

              {changingPrice && (
                <VariantPriceBaseSection control={form.control} name="base" templateBase={templateData?.pricing?.base} />
              )}

            </FormStack>
          </Form>
        </TabBarContent>

        {/* ── Tab: LDM ─────────────────────────────────────── */}
        <TabBarContent value="ldm" className="mt-0">
          <div className="space-y-5">

            {/* Header */}
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-black uppercase tracking-widest text-foreground">
                  LdM de producción
                </h4>
                <p className="text-2xs text-muted-foreground mt-0.5">
                  {variantsWithBOM === selectedVariants.length
                    ? `Todas las variantes tienen LDM configurada.`
                    : variantsWithBOM > 0
                      ? `${variantsWithBOM} de ${selectedVariants.length} variantes tienen LDM.`
                      : `Ninguna variante tiene LDM configurada.`}
                </p>
              </div>
              {variantsWithBOM === selectedVariants.length
                ? <Chip intent="success">Todas configuradas</Chip>
                : variantsWithBOM > 0
                  ? <Chip intent="warning">Parcial</Chip>
                  : <Chip intent="neutral">Sin configurar</Chip>}
            </div>

            <Button
              type="button"
              variant="outline"
              className="w-full h-control-md text-xs font-medium border-dashed"
              onClick={() => setBomModalOpen(true)}
            >
              <PlusCircle className="h-3.5 w-3.5 mr-2" />
              Crear LdM para la primera variante
            </Button>
            {templateData && (
              <CopyBomPanel
                template={templateData}
                variants={availableVariants}
                targets={selectedVariants}
                onCopied={() => onSaved(selectedVariants)}
              />
            )}

          </div>
        </TabBarContent>
          </div>
        </TabBar>

      {/* BOM create modal — anchored to first selected variant */}
      <Suspense fallback={null}>
          <BOMDrawer
            open={bomModalOpen}
            onOpenChange={(open) => setBomModalOpen(open)}
            product={anchorVariant}
            onSuccess={handleNewBOMSuccess}
          />
      </Suspense>
    </div>
    </SkeletonShell>
    </>
  )
}

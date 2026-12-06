/* eslint-disable no-restricted-syntax */
"use client"

import { useState, useEffect, useSyncExternalStore, lazy, Suspense } from "react"
import { createPortal } from "react-dom"
import { type Product } from "@/types/entities"
import { useForm, type UseFormReturn, type Resolver } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Form, FormField } from "@/components/ui/form"
import { Button } from "@/components/ui/button"
import { TabBar, TabBarContent, fadeInClass } from "@/components/shared"
import { FormStack, LabeledInput, ActionConfirmModal, SkeletonShell, MoneyDisplay } from "@/components/shared"
import { Factory, Barcode, CheckCircle2, PlusCircle, Pencil, Trash2, DollarSign } from "lucide-react"
import { Banner, Chip } from "@/components/shared"
import { cn } from "@/lib/utils"
import { applyApiFieldErrors, showApiError } from "@/lib/errors"
import { toast } from "sonner"
import { BarcodeModal } from "@/features/inventory/components/BarcodeModal"
import type { BOM, ProductMinimal } from "@/features/production"
import { templateAdjustments, variantPricingFromRead, variantPricingPayload } from './variantPricing'
import { VariantPriceBaseSection } from './VariantPriceBaseSection'
import { variantQuickEditSchema, type VariantQuickEditValues } from './schema'
import { getDomainConceptMessage } from "@/lib/entity-registry"
import { useUoMs } from "../../hooks/useUoMs"
import { useBOMs } from "../../hooks/useBOMs"
import { useProductMutations } from "../../hooks/useProductMutations"

// Carga bajo demanda: evita un import en ejecución contra el orden de features (ADR-0180).
const BOMDrawer = lazy(() =>
    import("@/features/production").then((m) => ({ default: m.BOMDrawer })),
)

interface VariantQuickEditFormProps {
  variant: Product
  templateData?: Product
  availableVariants?: Product[]
  onSaved: (updatedVariant: Product) => void
  onCancel: () => void
  onTabChange?: (tab: string) => void
}

const noopSubscribe = () => () => {}

export function VariantQuickEditForm({
  variant,
  templateData,
  onSaved,
}: VariantQuickEditFormProps) {
  // Portal del <form> oculto: solo en el cliente (sin setState en un effect).
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false)
  const { isUoMsLoading } = useUoMs()
  const { boms: availableBOMs, deleteBom, refetch: refetchVariantBOMs, isBOMsLoading } = useBOMs({ product_id: variant.id })
  const isFetchingInitialData = isUoMsLoading || isBOMsLoading
    const { updateProduct } = useProductMutations()
  const [isBarcodeModalOpen, setIsBarcodeModalOpen] = useState(false)
  const [activeTab, setActiveTab] = useState<string>('precios')
  const [bomModalOpen, setBomModalOpen] = useState(false)
  const [bomToEdit, setBomToEdit] = useState<BOM | undefined>(undefined)

  const defaults = (): VariantQuickEditValues => ({
    code: variant.code || "",
    base: variantPricingFromRead(variant.pricing),
  })

  const form: UseFormReturn<VariantQuickEditValues> = useForm<VariantQuickEditValues>({
    resolver: zodResolver(variantQuickEditSchema) as unknown as Resolver<VariantQuickEditValues>,
    defaultValues: defaults(),
  })

  useEffect(() => {
    form.reset({ code: variant.code || "", base: variantPricingFromRead(variant.pricing) })
    // uoms y availableBOMs se mantienen reactivos vía useUoMs / useBOMs —
    // ya no hace falta refetchear manualmente al cambiar de variant porque
    // el queryKey del useBOMs incluye variant.id (se re-fetchea solo).
  }, [variant, form])

  const [pendingDeleteBomId, setPendingDeleteBomId] = useState<number | null>(null)

  const handleDeleteBOM = (bomId: number) => setPendingDeleteBomId(bomId)

  const onConfirmDeleteBOM = async () => {
    if (pendingDeleteBomId === null) return
    try {
      // deleteBom invalida BOMS_QUERY_KEY + PRODUCTS_QUERY_KEY internamente
      // y emite su propio toast.
      await deleteBom(pendingDeleteBomId)
    } catch (e) {
      console.error(e)
      // El hook emite toast.error, pero registramos por si fuera otra causa.
      throw e
    }
  }

  const onSubmit = async (data: VariantQuickEditValues) => {
    // ADR-0163: la base de la variante viaja como `pricing.base`; solo el bruto (ADR-0151).
    const payload = { code: data.code || variant.code || "", ...variantPricingPayload(data.base) }
    try {
      const res = await updateProduct({ id: variant.id, payload })
      toast.success("Variante guardada")
      onSaved({ ...variant, ...res } as Product)
    } catch (e) {
      const applied = applyApiFieldErrors(e, form.setError, { prefix: "pricing." })
      if (applied.length === 0) showApiError(e, "Error al guardar variante")
    }
  }

  const inheritedRules = templateAdjustments(variant.pricing)

  const variantAsProductMinimal: ProductMinimal = {
    id: variant.id,
    name: variant.variant_display_name || variant.name,
    code: variant.code,
    product_type: variant.product_type,
  }

  return (
    <>
    {mounted && createPortal(
      <form id="quick-edit-form" onSubmit={(e) => { e.stopPropagation(); form.handleSubmit(onSubmit)(e) }} style={{ display: 'none' }} />,
      document.body
    )}
    <SkeletonShell isLoading={isFetchingInitialData} ariaLabel="Cargando editor rápido de variante" className="flex-1 flex flex-col">
    <div className={cn("surface-panel flex flex-col h-full shadow-card overflow-hidden", fadeInClass({ from: "right", distance: 4, duration: 300 }))}>
      <TabBar
          value={activeTab}
          onValueChange={setActiveTab}
          variant="underline"
          items={[
            { value: 'precios', label: 'Precios', icon: DollarSign },
            { value: 'ldm', label: 'LDM', icon: Factory, badge: availableBOMs.length > 0 ? availableBOMs.length : undefined },
          ]}
          className="flex-1"
          contentClassName="flex flex-col p-0"
        >
          <div className="flex-1 overflow-y-auto p-6 scrollbar-thin">

        {/* ── Tab: Precios ─────────────────────────────────── */}
        <TabBarContent value="precios" className="mt-0">
          <Form {...form}>
            <FormStack>

              <VariantPriceBaseSection control={form.control} name="base" templateBase={templateData?.pricing?.base} />

              {inheritedRules.length > 0 && (
                <div className="space-y-1">
                  <p className="text-3xs font-bold uppercase tracking-wider text-muted-foreground">Reglas de precio de la plantilla (solo lectura)</p>
                  <ul className="divide-y divide-border rounded-md border border-border text-sm">
                    {inheritedRules.map((r) => (
                      <li key={r.id} className="flex items-center justify-between px-3 py-2">
                        <span>{r.name}</span>
                        <span className="text-muted-foreground">
                          {r.rule_type === "DISCOUNT_PERCENTAGE" ? `−${Number(r.discount_percentage ?? 0)} %` : <MoneyDisplay amount={r.fixed_price_gross} inline />}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex items-end gap-2">
                <FormField
                  control={form.control}
                  name="code"
                  render={({ field, fieldState }) => (
                    <LabeledInput
                      {...field}
                      label="SKU / Código de Barras"
                      placeholder="Ej: VAR-001"
                      error={fieldState.error?.message}
                      className="h-10 font-mono"
                      containerClassName="flex-1"
                    />
                  )}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="shrink-0 h-control-lg w-10 rounded-md border-primary/10 hover:bg-primary/5 shadow-card transition-all mb-1 self-end"
                  onClick={() => setIsBarcodeModalOpen(true)}
                  title="Generador de Barras"
                >
                  <Barcode className="h-4 w-4 text-primary" />
                </Button>
                <BarcodeModal
                  open={isBarcodeModalOpen}
                  onOpenChange={setIsBarcodeModalOpen}
                  initialValue={form.getValues("code")}
                  onApply={(val) => {
                    form.setValue("code", val, { shouldDirty: true, shouldValidate: true })
                  }}
                />
              </div>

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
                  LdM de esta variante
                </h4>
                <p className="text-2xs text-muted-foreground mt-0.5">
                  {availableBOMs.length > 0
                    ? `${availableBOMs.length} LdM configurada(s) para esta variante.`
                    : "Esta variante aún no tiene LdM de producción propias."}
                </p>
              </div>
              {availableBOMs.length > 0
                ? <Chip intent="success">Configurada</Chip>
                : <Chip intent="neutral">Sin configurar</Chip>}
            </div>

            {/* BOM list — only BOMs of this specific variant */}
            {availableBOMs.length > 0 ? (
              <div className="space-y-2">
                {availableBOMs.map((bom) => (
                  <div
                    key={bom.id}
                    className="flex items-center justify-between p-3 rounded-md border bg-muted/10 hover:bg-muted/20 transition-colors"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <CheckCircle2 className={cn("h-4 w-4 shrink-0", bom.active ? "text-success" : "text-muted-foreground")} />
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate">{bom.name || `LDM #${bom.id}`}</p>
                        <span className="text-3xs text-muted-foreground">
                          {bom.active ? "Activa" : "Inactiva"} · Rend.&nbsp;{bom.yield_quantity ?? 1}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0 ml-2">
                      { }
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-control-xs w-7 text-muted-foreground hover:text-primary"
                        title="Editar LdM"
                        onClick={() => { setBomToEdit(bom); setBomModalOpen(true) }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      { }
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-control-xs w-7 text-muted-foreground hover:text-destructive"
                        title="Eliminar LdM"
                        onClick={() => bom.id !== undefined && handleDeleteBOM(bom.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-md border border-dashed border-muted-foreground/30 p-6 text-center bg-muted/5">
                <Factory className="h-8 w-8 text-muted-foreground/40 mx-auto mb-2" />
                <p className="text-xs text-muted-foreground font-medium">Sin LdM de producción</p>
                <p className="text-3xs text-muted-foreground/70 mt-1">
                  Cree una nueva LdM o clone desde el template padre u otra variante.
                </p>
              </div>
            )}

            {/* New BOM button */}
            <Button
              type="button"
              variant="outline"
              className="w-full h-control-md text-xs font-medium border-dashed"
              onClick={() => { setBomToEdit(undefined); setBomModalOpen(true) }}
            >
              <PlusCircle className="h-3.5 w-3.5 mr-2" />
              Nueva LdM
            </Button>

            {/* Clonar LdM: `variant_updates` ya no copia LdM desde la fase 3 de #276 (ver PR). */}
            <Banner tone="info">
              Clonar una LdM desde otra variante no está disponible por ahora. Cree la LdM con «Nueva LdM».
            </Banner>

          </div>
        </TabBarContent>
          </div>
        </TabBar>

      {/* BOM create / edit modal */}
      <Suspense fallback={null}>
          <BOMDrawer
            open={bomModalOpen}
            onOpenChange={(open) => {
              setBomModalOpen(open)
              if (!open) setBomToEdit(undefined)
            }}
            product={variantAsProductMinimal}
            bomToEdit={bomToEdit}
            onSuccess={() => {
              refetchVariantBOMs()
              setBomModalOpen(false)
              setBomToEdit(undefined)
            }}
          />
      </Suspense>

      <ActionConfirmModal
        open={pendingDeleteBomId !== null}
        onOpenChange={(open) => { if (!open) setPendingDeleteBomId(null) }}
        onConfirm={onConfirmDeleteBOM}
        title={getDomainConceptMessage('ldm', 'delete')}
        description="¿Eliminar esta lista de materiales? Esta acción no se puede deshacer."
        variant="destructive"
        confirmText="Eliminar"
      />
    </div>
    </SkeletonShell>
    </>
  )
}

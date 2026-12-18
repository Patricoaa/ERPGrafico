/**
 * ManufacturingSpecsEditor — TASK-108
 *
 * Shared controlled component for manufacturing phase configuration.
 * Replaces the ~10 useState variables in WorkOrderForm/index.tsx and
 * the duplicated phase UI in AdvancedManufacturingDrawer and WorkOrderMaterials.
 *
 * Consumers:
 *   - AdvancedManufacturingDrawer  (sales checkout, variant="modal", showContact)
 *   - WorkOrderForm/WorkOrderMaterials (production form, variant="inline")
 */

"use client"

import React, { type ReactNode } from "react"
import { Switch } from "@/components/ui/switch"
import { Button } from "@/components/ui/button"
import { Paintbrush, Printer, FileText, Wrench } from "lucide-react"
import { cn } from "@/lib/utils"
import { FormGrid } from "../FormGrid"
import { FormStack } from "../FormStack"
import { LabeledInput } from "../LabeledInput"
import { Section } from "../Section"
import { AttachmentField } from "../AttachmentField"
import { AttachmentList } from "../AttachmentList"
import { uploadValues, uploadedFiles, type AttachmentValue } from "../attachment-value"
import { fadeInClass } from "../fade-in-class"

// ── Canonical shape ───────────────────────────────────────────────────────────

export interface ManufacturingData {
  phases: {
    prepress: boolean
    press: boolean
    postpress: boolean
  }
  specifications: {
    prepress: string
    press: string
    postpress: string
  }
  design_needed: boolean
  /** New File objects (not yet uploaded) */
  design_files: File[]
  /** Design files picked by reference (Nextcloud), linked once the order exists */
  design_refs?: AttachmentValue[]
  /** Filenames of already-persisted design files */
  existing_design_files: string[]
  folio_enabled: boolean
  folio_start: string
  print_type: 'offset' | 'digital' | 'especial' | null
  internal_notes: string
  product_description: string
}

export function emptyManufacturingData(productDefaults?: {
  mfg_enable_prepress?: boolean
  mfg_enable_press?: boolean
  mfg_enable_postpress?: boolean
  mfg_prepress_design?: boolean
  mfg_prepress_folio?: boolean
  mfg_press_offset?: boolean
  mfg_press_digital?: boolean
  mfg_press_special?: boolean
}): ManufacturingData {
  let printType: ManufacturingData['print_type'] = null
  if (productDefaults?.mfg_press_offset) printType = 'offset'
  else if (productDefaults?.mfg_press_digital) printType = 'digital'
  else if (productDefaults?.mfg_press_special) printType = 'especial'

  return {
    phases: {
      prepress: !!productDefaults?.mfg_enable_prepress,
      press: !!productDefaults?.mfg_enable_press,
      postpress: !!productDefaults?.mfg_enable_postpress,
    },
    specifications: { prepress: '', press: '', postpress: '' },
    design_needed: !!productDefaults?.mfg_prepress_design,
    design_files: [],
    existing_design_files: [],
    folio_enabled: !!productDefaults?.mfg_prepress_folio,
    folio_start: '',
    print_type: printType,
    internal_notes: '',
    product_description: '',
  }
}

/** With numbering on, the initial number is mandatory. */
export function isFolioStartMissing(data: ManufacturingData): boolean {
  return data.phases.prepress && data.folio_enabled && !String(data.folio_start ?? '').trim()
}

export const FOLIO_START_REQUIRED = 'El número inicial es obligatorio con la numeración activada.'

// ── Props ─────────────────────────────────────────────────────────────────────

export interface ManufacturingSpecsEditorProps {
  value: ManufacturingData
  onChange: (next: ManufacturingData) => void

  /** Show product_description field (for products without BOM) */
  showProductDescription?: boolean
  /** Marks the product description as mandatory and shows why it was rejected. */
  descriptionRequired?: boolean
  descriptionError?: string
  /** Why the initial folio number was rejected. */
  folioError?: string
  /** Field shown next to the description (the delivery date of a work order). */
  descriptionAside?: ReactNode
  /** A single stage's screen: only its card, always open, with no description. */
  onlyPhase?: keyof ManufacturingData['phases']
  /** Why the design requirement can't change although the rest of the phase can. */
  designNeededLocked?: string
  /** Replaces the design files block, for hosts that keep the files elsewhere. */
  designFilesSlot?: ReactNode

  /** Show internal_notes textarea (wizard / production context) */
  showInternalNotes?: boolean

  /** Visual density */
  variant?: 'modal' | 'inline'

  disabled?: boolean

  /**
   * Phases that can no longer change (their stage already started), with the reason.
   * A locked phase can't be toggled nor edited; the others stay editable.
   */
  lockedPhases?: Partial<Record<keyof ManufacturingData['phases'], string>>

}

// ── Component ─────────────────────────────────────────────────────────────────

export function ManufacturingSpecsEditor({
  value,
  onChange,
  showProductDescription = false,
  descriptionRequired,
  descriptionError,
  descriptionAside,
  folioError,
  onlyPhase,
  designNeededLocked,
  designFilesSlot,
  showInternalNotes = false,
  disabled = false,
  lockedPhases,
}: ManufacturingSpecsEditorProps) {
  const phaseDisabled = (phase: keyof ManufacturingData['phases']) => disabled || !!lockedPhases?.[phase]

  const set = (patch: Partial<ManufacturingData>) =>
    onChange({ ...value, ...patch })

  const setPhase = (phase: keyof ManufacturingData['phases'], v: boolean) =>
    set({ phases: { ...value.phases, [phase]: v } })

  const setSpec = (phase: keyof ManufacturingData['specifications'], v: string) =>
    set({ specifications: { ...value.specifications, [phase]: v } })

  const removeExistingFile = (index: number) =>
    set({ existing_design_files: value.existing_design_files.filter((_, i) => i !== index) })

  // Same quiet border as the notched fields; an off phase only fades.
  const phaseCardClass = (enabled: boolean) => cn(
    "relative group h-full p-5 rounded-md border border-border transition-colors duration-300",
    enabled ? "bg-card" : "bg-muted/20 opacity-70",
  )

  const shows = (phase: keyof ManufacturingData['phases']) => !onlyPhase || onlyPhase === phase
  const isOpen = (phase: keyof ManufacturingData['phases']) => onlyPhase === phase || value.phases[phase]
  const phaseSpan = onlyPhase ? 12 : 4

  const phaseToggle = (phase: keyof ManufacturingData['phases']) => (
    <div className="flex items-center justify-between mb-4 mt-1">
      <span className="text-2xs font-bold uppercase tracking-widest text-muted-foreground">
        {lockedPhases?.[phase] ? "Fase cerrada" : onlyPhase ? "Fase habilitada" : "Habilitar fase"}
      </span>
      <Switch
        checked={isOpen(phase)}
        onCheckedChange={v => setPhase(phase, v)}
        className="scale-75 data-[state=checked]:bg-primary"
        disabled={!!onlyPhase || phaseDisabled(phase)}
        title={lockedPhases?.[phase]}
      />
    </div>
  )

  return (
    <FormStack>
      {/* Optional: Product description for products without BOM */}
      {showProductDescription && (
        <FormGrid>
          <FormGrid.Item span={descriptionAside ? 2 : "full"}>
            <LabeledInput
              label="Descripción del Trabajo"
              required={descriptionRequired}
              error={descriptionError}
              placeholder="Detalles específicos del producto…"
              value={value.product_description}
              onChange={e => set({ product_description: e.target.value })}
              disabled={disabled}
            />
          </FormGrid.Item>
          {descriptionAside && <FormGrid.Item span={2}>{descriptionAside}</FormGrid.Item>}
        </FormGrid>
      )}

      {!onlyPhase && <Section.Header title="Especificaciones Técnicas" icon={Wrench} />}

      <FormGrid columns={12}>

        {/* ── Pre-Impresión ─────────────────────────────────────────────── */}
        {shows('prepress') && (
        <FormGrid.Item span={phaseSpan}>
          <div className={phaseCardClass(isOpen('prepress'))}>
            <Section.Header spaced title="Pre-Impresión" icon={Paintbrush} className="pt-0 pb-4" />

            {phaseToggle('prepress')}

            {isOpen('prepress') && (
              <div className={fadeInClass({ from: "top", duration: 300 })}>
                <FormStack>
                  <LabeledInput
                    label="Especificaciones"
                    as="textarea"
                    rows={3}
                    value={value.specifications.prepress}
                    onChange={e => setSpec('prepress', e.target.value)}
                    placeholder="Instrucciones de diseño…"
                    disabled={phaseDisabled('prepress')}
                  />

                  <div className="flex items-center justify-between px-3 py-2 rounded-sm bg-muted/20 border border-border">
                    <span className="text-2xs font-bold uppercase tracking-widest text-muted-foreground">Diseño requerido</span>
                    <Switch
                      checked={value.design_needed}
                      onCheckedChange={v => set({ design_needed: v })}
                      className="scale-75 data-[state=checked]:bg-primary"
                      disabled={phaseDisabled('prepress') || !!designNeededLocked}
                      title={designNeededLocked}
                    />
                  </div>

                  {designFilesSlot ?? ((value.design_needed || value.existing_design_files.length > 0 || value.design_files.length > 0) && (
                    <div className="space-y-2">
                      <AttachmentList
                        attachments={value.existing_design_files.map((name, index) => ({ id: index, name }))}
                        density="compact"
                        hideWhenEmpty
                        label="Archivos de diseño guardados"
                        onRemove={phaseDisabled('prepress') ? undefined : (row) => removeExistingFile(Number(row.id))}
                      />
                      <AttachmentField
                        
                        multiple
                        sources={["upload"]}
                        value={uploadValues(value.design_files)}
                        onChange={(next) => set({ design_files: uploadedFiles(next) })}
                        disabled={phaseDisabled('prepress')}
                      />
                    </div>
                  ))}

                  <div className="flex items-center justify-between px-3 py-2 rounded-sm bg-muted/20 border border-border">
                    <span className="text-2xs font-bold uppercase tracking-widest text-muted-foreground">Numeración (folio)</span>
                    <Switch
                      checked={value.folio_enabled}
                      onCheckedChange={v => set({ folio_enabled: v })}
                      className="scale-75 data-[state=checked]:bg-primary"
                      disabled={phaseDisabled('prepress')}
                    />
                  </div>
                  {value.folio_enabled && (
                    <div className={fadeInClass({ zoom: true, fade: false, duration: 200 })}>
                      <LabeledInput
                        label="N° Inicial"
                        required
                        error={folioError}
                        placeholder="Ej: 0001"
                        value={value.folio_start}
                        onChange={e => set({ folio_start: e.target.value })}
                        disabled={phaseDisabled('prepress')}
                      />
                    </div>
                  )}
                </FormStack>
              </div>
            )}
          </div>
        </FormGrid.Item>
        )}

        {/* ── Impresión ─────────────────────────────────────────────────── */}
        {shows('press') && (
        <FormGrid.Item span={phaseSpan}>
          <div className={phaseCardClass(isOpen('press'))}>
            <Section.Header spaced title="Impresión" icon={Printer} className="pt-0 pb-4" />

            {phaseToggle('press')}

            {isOpen('press') && (
              <div className={fadeInClass({ from: "top", duration: 300 })}>
                <FormStack>
                  <LabeledInput
                    label="Especificaciones"
                    as="textarea"
                    rows={3}
                    value={value.specifications.press}
                    onChange={e => setSpec('press', e.target.value)}
                    placeholder="Tintas, papel, terminaciones…"
                    disabled={phaseDisabled('press')}
                  />

                  <div>
                    <span className="mb-2 block text-2xs font-bold uppercase tracking-widest text-muted-foreground">Tecnología</span>
                    <div className="grid grid-cols-3 gap-1.5 p-1 bg-muted/30 rounded-sm border border-border/40">
                      {(['offset', 'digital', 'especial'] as const).map(type => (
                        <Button
                          key={type}
                          type="button"
                          variant={value.print_type === type ? "default" : "ghost"}
                          size="sm"
                          disabled={phaseDisabled('press')}
                          className={cn(
                            "h-control-xs text-3xs uppercase font-medium tracking-tight transition-all",
                            value.print_type === type
                              ? "bg-primary text-primary-foreground shadow-card"
                              : "text-muted-foreground hover:bg-primary/5 hover:text-primary"
                          )}
                          onClick={() => set({ print_type: type })}
                        >
                          {type}
                        </Button>
                      ))}
                    </div>
                  </div>
                </FormStack>
              </div>
            )}
          </div>
        </FormGrid.Item>
        )}

        {/* ── Post-Impresión ────────────────────────────────────────────── */}
        {shows('postpress') && (
        <FormGrid.Item span={phaseSpan}>
          <div className={phaseCardClass(isOpen('postpress'))}>
            <Section.Header spaced title="Post-Impresión" icon={FileText} className="pt-0 pb-4" />

            {phaseToggle('postpress')}

            {isOpen('postpress') && (
              <div className={fadeInClass({ from: "top", duration: 300 })}>
                <FormStack>
                  <LabeledInput
                    label="Especificaciones"
                    as="textarea"
                    rows={3}
                    value={value.specifications.postpress}
                    onChange={e => setSpec('postpress', e.target.value)}
                    placeholder="Acabados, laminado, troquel…"
                    disabled={phaseDisabled('postpress')}
                  />
                </FormStack>
              </div>
            )}
          </div>
        </FormGrid.Item>
        )}
      </FormGrid>

      {/* Optional: Internal notes (wizard/production context) */}
      {showInternalNotes && (
        <FormStack>
          <Section.Header title="Instrucciones de Taller" icon={FileText} />
          <LabeledInput
            as="textarea"
            label=""
            rows={4}
            placeholder="Instrucciones para el equipo de producción…"
            value={value.internal_notes}
            onChange={e => set({ internal_notes: e.target.value })}
            disabled={disabled}
          />
        </FormStack>
      )}
    </FormStack>
  )
}

"use client"

import { useState, type ReactNode } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { toast } from "sonner"
import { Check, Cog, Eye, Pencil, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ManufacturingConfigFields, emptyManufacturingData, FormGrid, LabeledInput, StepHeader } from '@/components/shared'
import { UoMSelector } from '@/components/selectors'
import { useProduct } from '@/features/inventory'
import { useUoMs } from '../../hooks'
import type { ManufacturingData, ManufacturingContact } from "@/components/shared"
import { designFileUrls } from "../WizardRightSidebar"
import type { WorkOrder } from "../../types"
import { canEditMfgSection } from "../../lib/mfgConfigEditability"
import { useWizardStore } from "../WorkOrderWizardStore"
import { productionApi } from "../../api/productionApi"
import { getErrorMessage } from "@/lib/errors"

// Fields are controlled by ManufacturingConfigFields; the form only owns submit.
const mfgConfigSchema = z.object({})

interface ManufacturingConfigSummaryProps {
    order: WorkOrder
    onSaved: () => void
    headerActions?: ReactNode
}

type Phase = keyof ManufacturingData['phases']
const PHASES: Phase[] = ['prepress', 'press', 'postpress']

/**
 * Step 3 once the work order exists.
 *
 * Product, quantity and dates live in the right rail and the sale order, so this
 * step only carries what the operator can still change: contact/reference,
 * job description and the specifications of the phases not closed yet. Editing is
 * switched from the step header ("Editar"), which puts the wizard in edit-in-place;
 * the footer saves.
 */
export function ManufacturingConfigSummary({ order, onSaved, headerActions }: ManufacturingConfigSummaryProps) {
    const { stepMode, setStepMode } = useWizardStore()
    const editing = stepMode === 'edit-in-place'
    const form = useForm({ resolver: zodResolver(mfgConfigSchema) })
    const [saving, setSaving] = useState(false)

    const stageData = order.stage_data ?? {}
    // Only a manual draft owns its volume; a linked one takes it from the sale order.
    const canEditVolume = canEditMfgSection('volume', order).canEdit
    const { product } = useProduct(canEditVolume && order.main_product_id ? Number(order.main_product_id) : null)
    const { data: uoms = [] } = useUoMs()
    const [volume, setVolume] = useState({ quantity: "", uomId: "" })
    const savedVolume = () => ({ quantity: String(stageData.quantity ?? ""), uomId: String(stageData.uom_id ?? "") })
    // A phase freezes once its stage starts; the others (and the contact) stay editable.
    const lockedPhases: Partial<Record<Phase, string>> = {}
    for (const phase of PHASES) {
        const { canEdit, reason } = canEditMfgSection(phase, order)
        if (!canEdit) lockedPhases[phase] = reason ?? 'Fase cerrada.'
    }

    const toMfgData = (): ManufacturingData => ({
        phases: {
            prepress: stageData.phases?.prepress ?? false,
            press: stageData.phases?.press ?? false,
            postpress: stageData.phases?.postpress ?? false,
        },
        specifications: {
            prepress: stageData.prepress_specs ?? "",
            press: stageData.press_specs ?? "",
            postpress: stageData.postpress_specs ?? "",
        },
        design_needed: stageData.design_needed ?? false,
        design_files: [],
        existing_design_files: stageData.design_attachments ?? [],
        folio_enabled: stageData.folio_enabled ?? false,
        folio_start: stageData.folio_start ?? "",
        print_type: (stageData.print_type as ManufacturingData['print_type']) ?? null,
        internal_notes: stageData.internal_notes ?? "",
        product_description: stageData.product_description ?? "",
    })
    const toContact = (): ManufacturingContact | null =>
        stageData.contact_id
            ? { id: Number(stageData.contact_id), name: stageData.contact_name ?? "", tax_id: stageData.contact_tax_id ?? "" }
            : null

    const [mfgData, setMfgData] = useState<ManufacturingData>(emptyManufacturingData())
    const [contact, setContact] = useState<ManufacturingContact | null>(null)

    // Entering edit mode starts from the saved data (adjust state during render, no effect).
    const [prevEditing, setPrevEditing] = useState(editing)
    if (editing !== prevEditing) {
        setPrevEditing(editing)
        if (editing) {
            setMfgData(toMfgData())
            setContact(toContact())
            setVolume(savedVolume())
        }
    }

    const handleSave = async () => {
        if (!editing || saving) return
        const saved = savedVolume()
        const volumeChanged = canEditVolume && (volume.quantity !== saved.quantity || volume.uomId !== saved.uomId)
        if (volumeChanged && !(Number(volume.quantity) > 0 && volume.uomId)) {
            toast.error("La cantidad (mayor que cero) y la unidad son obligatorias")
            return
        }
        setSaving(true)
        try {
            const fd = new FormData()
            if (contact) fd.append('related_contact', String(contact.id))
            // Only the edited keys of open phases: the server merges them and rejects closed ones.
            const open = (phase: Phase) => !lockedPhases[phase]
            const payload: Record<string, unknown> = {
                contact_id: contact?.id ?? null,
                contact_name: contact?.name ?? null,
                contact_tax_id: contact?.tax_id ?? null,
                product_description: mfgData.product_description,
                phases: Object.fromEntries(PHASES.map((p) => [p, open(p) ? mfgData.phases[p] : stageData.phases?.[p] ?? false])),
                specifications: mfgData.specifications,
            }
            if (open('prepress')) Object.assign(payload, {
                prepress_specs: mfgData.specifications.prepress,
                design_needed: mfgData.design_needed,
                folio_enabled: mfgData.folio_enabled,
                folio_start: mfgData.folio_start,
                design_attachments: mfgData.existing_design_files,
            })
            if (open('press')) Object.assign(payload, { press_specs: mfgData.specifications.press, print_type: mfgData.print_type })
            if (open('postpress')) Object.assign(payload, { postpress_specs: mfgData.specifications.postpress })
            fd.append('stage_data', JSON.stringify(payload))
            if (open('prepress')) mfgData.design_files.forEach((file, i) => fd.append(`design_file_${i}`, file))

            if (volumeChanged) {
                await productionApi.updateSection(order.id, 'volume', { quantity: Number(volume.quantity), uom_id: Number(volume.uomId) })
            }
            await productionApi.patchWorkOrder(order.id, fd)
            toast.success("Cambios guardados correctamente")
            setStepMode('view')
            onSaved()
        } catch (err) {
            toast.error(getErrorMessage(err) || "Error al guardar los cambios")
        } finally {
            setSaving(false)
        }
    }

    const isTerminal = order.status === 'FINISHED' || order.status === 'CANCELLED'

    // Editing: replace whatever came from the parent with explicit cancel + save.
    // View: use the wizard's header actions (WizardStageActions toggle) when provided,
    //       or fall back to a local edit button for standalone use.
    const headerRight = editing ? (
        <div className="flex items-center gap-2">
            <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5 h-control-sm text-xs"
                onClick={() => setStepMode('view')}
            >
                <X className="h-3.5 w-3.5" />Cancelar
            </Button>
            <Button
                type="submit"
                form="wizard-edit-form"
                size="sm"
                disabled={saving}
                className="gap-1.5 h-control-sm text-xs"
            >
                <Check className="h-3.5 w-3.5" />{saving ? 'Guardando...' : 'Guardar cambios'}
            </Button>
        </div>
    ) : (
        headerActions ?? (
            isTerminal ? (
                <span className="inline-flex items-center gap-1.5 rounded-md border border-border/50 bg-muted/60 px-2.5 py-1 text-xs text-muted-foreground">
                    <Eye className="h-3 w-3 shrink-0" aria-hidden />Solo lectura
                </span>
            ) : (
                <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="gap-1.5 text-muted-foreground hover:text-foreground h-control-xs text-xs"
                    onClick={() => setStepMode('edit-in-place')}
                >
                    <Pencil className="h-3.5 w-3.5" /> Editar
                </Button>
            )
        )
    )

    return (
        <div className="flex flex-1 flex-col gap-5">
            <StepHeader
                title="Configuración de Fabricación"
                description="Especificaciones técnicas, fases de producción y contacto asociado."
                icon={Cog}
                rightContent={headerRight}
            />
            <form id="wizard-edit-form" onSubmit={form.handleSubmit(handleSave)}>
                {editing && canEditVolume && (
                    <FormGrid>
                        <FormGrid.Item span={2}>
                            <LabeledInput
                                label="Cantidad a Fabricar"
                                type="number"
                                step="0.01"
                                min="0"
                                required
                                value={volume.quantity}
                                onChange={(e) => setVolume((v) => ({ ...v, quantity: e.target.value }))}
                            />
                        </FormGrid.Item>
                        <FormGrid.Item span={2}>
                            <UoMSelector
                                value={volume.uomId}
                                onChange={(uomId) => setVolume((v) => ({ ...v, uomId }))}
                                uoms={uoms as unknown as Parameters<typeof UoMSelector>[0]['uoms']}
                                product={(product ? { id: product.id, name: product.name, uom: product.uom, category: product.category_id, allowed_sale_uoms: product.allowed_sale_uoms } : null) as unknown as Parameters<typeof UoMSelector>[0]['product']}
                                context="sale"
                                variant="standalone"
                                required
                            />
                        </FormGrid.Item>
                    </FormGrid>
                )}
                <ManufacturingConfigFields
                    data={editing ? mfgData : toMfgData()}
                    onDataChange={setMfgData}
                    contact={editing ? contact : toContact()}
                    onContactChange={setContact}
                    disabled={!editing}
                    lockedPhases={lockedPhases}
                    existingFileUrls={designFileUrls(order, stageData.design_attachments ?? [])}
                />
            </form>
        </div>
    )
}

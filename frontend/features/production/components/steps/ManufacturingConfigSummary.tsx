"use client"

import { useState, type ReactNode } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { toast } from "sonner"
import { CalendarDays, Check, Cog, Eye, Pencil, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ManufacturingConfigFields, emptyManufacturingData, FormGrid, FormStack, LabeledInput, Section, StepHeader } from '@/components/shared'
import { UoMSelector } from '@/components/selectors'
import { useProduct } from '@/features/inventory'
import { useUoMs } from '../../hooks'
import { format } from 'date-fns'
import { toDate } from '@/lib/utils'
import { ConfigDateSection } from '../shared/ConfigDateSection'
import type { ManufacturingData, ManufacturingContact } from "@/components/shared"
import { mfgDataFromStage } from "../../lib/mfgDataFromStage"
import { DesignFilesSection, keptDesignNames, noDesignFileChanges, saveDesignFiles } from "../shared/DesignFilesSection"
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
 * The same layout as when configuring it, read-only until "Editar" (header) puts the
 * wizard in edit-in-place. Only a manual order owns its volume.
 */
export function ManufacturingConfigSummary({ order, onSaved, headerActions }: ManufacturingConfigSummaryProps) {
    const { stepMode, setStepMode } = useWizardStore()
    const editing = stepMode === 'edit-in-place'
    const form = useForm({ resolver: zodResolver(mfgConfigSchema) })
    const [saving, setSaving] = useState(false)

    const stageData = order.stage_data ?? {}
    // Only a manual draft owns its volume; a linked one takes it from the sale order.
    const isManual = !order.sale_order
    const canEditVolume = canEditMfgSection('volume', order).canEdit
    const { product } = useProduct(isManual && order.main_product_id ? Number(order.main_product_id) : null)
    const { data: uoms = [] } = useUoMs()
    const [volume, setVolume] = useState({ quantity: "", uomId: "" })
    const savedVolume = () => ({ quantity: String(stageData.quantity ?? ""), uomId: String(stageData.uom_id ?? "") })
    // A phase freezes once its stage starts; the others (and the contact) stay editable.
    const lockedPhases: Partial<Record<Phase, string>> = {}
    for (const phase of PHASES) {
        const { canEdit, reason } = canEditMfgSection(phase, order)
        if (!canEdit) lockedPhases[phase] = reason ?? 'Fase cerrada.'
    }

    const toMfgData = () => mfgDataFromStage(order.stage_data)
    const toContact = (): ManufacturingContact | null =>
        stageData.contact_id
            ? { id: Number(stageData.contact_id), name: stageData.contact_name ?? "", tax_id: stageData.contact_tax_id ?? "" }
            : null

    const [mfgData, setMfgData] = useState<ManufacturingData>(emptyManufacturingData())
    const [contact, setContact] = useState<ManufacturingContact | null>(null)
    const [files, setFiles] = useState(noDesignFileChanges)
    const savedPlanning = () => ({
        startDate: order.start_date ? toDate(order.start_date) : undefined,
        dueDate: order.estimated_completion_date ? toDate(order.estimated_completion_date) : undefined,
    })
    const [planning, setPlanning] = useState(savedPlanning)
    // The server freezes the design requirement once Pre-Press starts.
    const designLocked = !['MATERIAL_ASSIGNMENT', 'MATERIAL_APPROVAL', 'OUTSOURCING_ASSIGNMENT'].includes(order.current_stage ?? '')

    // Entering edit mode starts from the saved data (adjust state during render, no effect).
    const [prevEditing, setPrevEditing] = useState(editing)
    if (editing !== prevEditing) {
        setPrevEditing(editing)
        if (editing) {
            setMfgData(toMfgData())
            setContact(toContact())
            setFiles(noDesignFileChanges())
            setVolume(savedVolume())
            setPlanning(savedPlanning())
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
            if (planning.startDate) fd.append('start_date', format(planning.startDate, 'yyyy-MM-dd'))
            if (planning.dueDate) fd.append('estimated_completion_date', format(planning.dueDate, 'yyyy-MM-dd'))
            // Only the edited keys of open phases: the server merges them and rejects closed ones.
            const open = (phase: Phase) => !lockedPhases[phase]
            const payload: Record<string, unknown> = {
                contact_id: contact?.id ?? null,
                contact_name: contact?.name ?? null,
                contact_tax_id: contact?.tax_id ?? null,
                product_description: mfgData.product_description,
                internal_notes: mfgData.internal_notes,
                phases: Object.fromEntries(PHASES.map((p) => [p, open(p) ? mfgData.phases[p] : stageData.phases?.[p] ?? false])),
                specifications: mfgData.specifications,
            }
            if (open('prepress')) Object.assign(payload, {
                prepress_specs: mfgData.specifications.prepress,
                design_needed: mfgData.design_needed,
                folio_enabled: mfgData.folio_enabled,
                folio_start: mfgData.folio_start,
                design_attachments: keptDesignNames(order, files),
            })
            if (open('press')) Object.assign(payload, { press_specs: mfgData.specifications.press, print_type: mfgData.print_type })
            if (open('postpress')) Object.assign(payload, { postpress_specs: mfgData.specifications.postpress })
            fd.append('stage_data', JSON.stringify(payload))

            if (volumeChanged) {
                await productionApi.updateSection(order.id, 'volume', { quantity: Number(volume.quantity), uom_id: Number(volume.uomId) })
            }
            await productionApi.patchWorkOrder(order.id, fd)
            if (open('prepress')) await saveDesignFiles(order, files)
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
        <FormStack level="sections">
            <StepHeader
                title="Configuración de Fabricación"
                description="Especificaciones técnicas, fases de producción y contacto asociado."
                icon={Cog}
                rightContent={headerRight}
            />
            <form id="wizard-edit-form" onSubmit={form.handleSubmit(handleSave)}>
                <FormStack level="sections">
                {isManual && (
                    <FormGrid>
                        <FormGrid.Item span={2}>
                            <LabeledInput
                                label="Cantidad a Fabricar"
                                type="number"
                                step="0.01"
                                min="0"
                                required
                                value={editing ? volume.quantity : savedVolume().quantity}
                                disabled={!editing || !canEditVolume}
                                onChange={(e) => setVolume((v) => ({ ...v, quantity: e.target.value }))}
                            />
                        </FormGrid.Item>
                        <FormGrid.Item span={2}>
                            <UoMSelector
                                value={editing ? volume.uomId : savedVolume().uomId}
                                disabled={!editing || !canEditVolume}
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
                    designNeededLocked={designLocked ? "Se define antes de iniciar la Pre-Impresión." : undefined}
                    descriptionAside={
                        <ConfigDateSection
                            label="Fecha de entrega"
                            date={editing ? planning.dueDate : savedPlanning().dueDate}
                            onDateChange={(dueDate) => setPlanning((p) => ({ ...p, dueDate }))}
                            disabled={!editing}
                        />
                    }
                    designFilesSlot={
                        <DesignFilesSection
                            order={order}
                            {...(editing && !lockedPhases.prepress ? { changes: files, onChange: setFiles } : {})}
                        />
                    }
                />
                <Section.Header title="Planificación" icon={CalendarDays} />
                <FormGrid>
                    <FormGrid.Item span={2}>
                        <ConfigDateSection
                            label="Fecha de inicio"
                            date={editing ? planning.startDate : savedPlanning().startDate}
                            onDateChange={(startDate) => setPlanning((p) => ({ ...p, startDate }))}
                            disabled={!editing}
                        />
                    </FormGrid.Item>
                </FormGrid>
                <LabeledInput
                    label="Instrucciones internas"
                    as="textarea"
                    rows={3}
                    value={editing ? mfgData.internal_notes : toMfgData().internal_notes}
                    onChange={(e) => setMfgData((d) => ({ ...d, internal_notes: e.target.value }))}
                    disabled={!editing}
                />
                </FormStack>
            </form>
        </FormStack>
    )
}

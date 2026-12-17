"use client"

/**
 * The design files of a work order, the same block in Configuration and in Pre-Press.
 * Its source is the order's attachments, so what is added or removed in one place is
 * added or removed in the other. `design_attachments` only remembers names captured
 * without their file (older orders, sales saved without uploading).
 */

import { useState } from "react"
import { Cloud, ExternalLink, FileText, Link2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { FormStack, NextcloudFileLink, uploadedFiles, type AttachmentValue } from "@/components/shared"
import { AttachmentSourceSelector, EntityReferencePicker } from "@/components/selectors"
import { DocumentRefLink } from "@/features/documents"
import { formatBytes } from "@/lib/utils"
import { productionApi } from "../../api/productionApi"
import type { ProductionAttachment, WorkOrder } from "../../types"

export interface DesignFileChanges {
    added: AttachmentValue[]
    removedIds: number[]
    removedNames: string[]
}

export const noDesignFileChanges = (): DesignFileChanges => ({ added: [], removedIds: [], removedNames: [] })

/** Names with no file behind them. */
const namesWithoutFile = (order: WorkOrder) => {
    const attached = new Set((order.attachments ?? []).map((a) => a.original_filename))
    return (order.stage_data?.design_attachments ?? []).filter((name) => !attached.has(name))
}

/** What `design_attachments` keeps once the changes are saved. */
export function keptDesignNames(order: WorkOrder, changes: DesignFileChanges): string[] {
    const gone = new Set([
        ...changes.removedNames,
        ...(order.attachments ?? []).filter((a) => changes.removedIds.includes(a.id)).map((a) => a.original_filename),
    ])
    return (order.stage_data?.design_attachments ?? []).filter((name) => !gone.has(name))
}

/** Saved after the rest of the section, so a rejected save doesn't upload them twice. */
export async function saveDesignFiles(order: WorkOrder, changes: DesignFileChanges): Promise<void> {
    const files = uploadedFiles(changes.added)
    if (files.length > 0) await productionApi.addDesignFiles(order.id, files)
    const entityRefs = changes.added.flatMap((i) => (i.kind === "entity" ? [{ label: i.label, id: i.id }] : []))
    const nextcloudRefs = changes.added.flatMap((i) => (i.kind === "nextcloud" ? [{ fileId: i.fileId, path: i.path }] : []))
    if (entityRefs.length > 0 || nextcloudRefs.length > 0) {
        await productionApi.addReferences(order.id, { entityRefs, nextcloudRefs })
    }
    for (const id of changes.removedIds) await productionApi.removeAttachment(order.id, id)

}

function FileName({ att }: { att: ProductionAttachment }) {
    const target = att.target
    if (att.kind === "NEXTCLOUD" && target && "file_id" in target) {
        return (
            <>
                <Cloud className="h-3.5 w-3.5 shrink-0 text-primary" />
                <span className="min-w-0 flex-1 truncate"><NextcloudFileLink fileId={target.file_id} name={att.original_filename} /></span>
            </>
        )
    }
    if (att.kind === "ENTITY" && target && "label" in target) {
        return (
            <>
                <Link2 className="h-3.5 w-3.5 shrink-0 text-primary" />
                <span className="min-w-0 flex-1 truncate"><DocumentRefLink label={target.label} id={target.id} display={att.original_filename} /></span>
            </>
        )
    }
    return (
        <a href={att.file} target="_blank" rel="noopener noreferrer" className="pointer-events-auto flex min-w-0 flex-1 items-center gap-2">
            <FileText className="h-3.5 w-3.5 shrink-0 text-primary" />
            <span className="min-w-0 flex-1 truncate font-medium" title={att.original_filename}>{att.original_filename}</span>
            <span className="shrink-0 tabular-nums text-muted-foreground">{formatBytes(Number(att.file_size ?? 0))}</span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        </a>
    )
}

function Row({ name, onRemove, children }: { name: string; onRemove?: () => void; children: React.ReactNode }) {
    return (
        <li className="flex items-center gap-2 surface-item px-3 py-2 text-xs">
            {children}
            {onRemove && (
                <Button type="button" variant="ghost" size="icon" className="h-6 w-6 shrink-0" aria-label={`Quitar ${name}`} onClick={onRemove}>
                    <X className="h-3.5 w-3.5" />
                </Button>
            )}
        </li>
    )
}

interface DesignFilesSectionProps {
    order: WorkOrder
    /** Without changes the block is read-only. */
    changes?: DesignFileChanges
    onChange?: (next: DesignFileChanges) => void
    /** Editable but without the field to add files (they are added elsewhere). */
    removeOnly?: boolean
}

export function DesignFilesSection({ order, changes, onChange, removeOnly }: DesignFilesSectionProps) {
    const [rejection, setRejection] = useState<string | null>(null)
    const editable = !!changes && !!onChange
    const attachments = (order.attachments ?? []).filter((a) => !changes?.removedIds.includes(a.id))
    const names = namesWithoutFile(order).filter((n) => !changes?.removedNames.includes(n))
    const checkout = order.checkout_files ?? []
    const empty = attachments.length + names.length + checkout.length === 0

    return (
        <section aria-label="Archivos de diseño">
            <FormStack>
            <h4 className="text-xs font-medium text-muted-foreground">Archivos de diseño y adjuntos de la OT</h4>
            {empty && (!editable || removeOnly) && <p className="text-xs text-muted-foreground">Sin archivos</p>}
            <ul className="grid gap-2">
                {attachments.map((att) => (
                    <Row key={att.id} name={att.original_filename}
                        onRemove={editable ? () => onChange({ ...changes, removedIds: [...changes.removedIds, att.id] }) : undefined}>
                        <FileName att={att} />
                    </Row>
                ))}
                {names.map((name) => (
                    <Row key={name} name={name}
                        onRemove={editable ? () => onChange({ ...changes, removedNames: [...changes.removedNames, name] }) : undefined}>
                        <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        <span className="min-w-0 flex-1 truncate">{name}</span>
                        <span className="shrink-0 text-muted-foreground">Sin archivo</span>
                    </Row>
                ))}
                {checkout.map((att) => (
                    <Row key={`checkout-${att.id}`} name={att.original_filename}>
                        <FileName att={att} />
                        <span className="shrink-0 text-muted-foreground">De la venta</span>
                    </Row>
                ))}
            </ul>
            {rejection && <p className="text-xs text-destructive">{rejection}</p>}
            {editable && !removeOnly && (
                <AttachmentSourceSelector
                    label="Agregar archivo"
                    accept=".pdf,image/*,.ai,.eps,.indd,.cdr"
                    value={changes.added}
                    onChange={(added) => onChange({ ...changes, added })}
                    onRejection={setRejection}
                    extraActions={
                        <EntityReferencePicker
                            onPick={(entity) => {
                                if (changes.added.some((i) => i.kind === "entity" && i.label === entity.label && i.id === entity.id)) return
                                onChange({ ...changes, added: [...changes.added, { kind: "entity", ...entity }] })
                            }}
                            trigger={
                                <Button type="button" variant="ghost" size="sm" className="gap-1 text-2xs text-muted-foreground">
                                    <Link2 aria-hidden className="size-3" /> Documento del ERP
                                </Button>
                            }
                        />
                    }
                />
            )}
            </FormStack>
        </section>
    )
}

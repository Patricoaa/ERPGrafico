"use client"

import { useMemo, type ReactNode } from "react"
import {
    Banner,
    CancelButton,
    DocumentActionsMenu,
    Drawer,
    DrawerLayout,
    FormFooter,
    SkeletonShell,
    StatusBadge,
    SubmitButton,
    type DocumentActionItem,
    type DocumentOutputActions,
} from "@/components/shared"
import { EntitySidebar, auditTypeForLabel, type AuditEntityType } from "@/features/comments"
import { getEntityMetadata } from "@/lib/entity-registry"
import { getErrorMessage } from "@/lib/errors"
import type { EditLock } from "@/lib/edit-policy"
import type { FormComplexity } from "@/lib/form-widths"
import { ENTITY_DRAWER_PRESETS } from "./entityDrawerPresets"
import type { EntityDrawerArchetype } from "./resolveEntityDrawerMode"
import { useDrawerIdentity, type UseDrawerIdentityOptions } from "./useDrawerIdentity"
import { useEntityDrawerMode } from "./useEntityDrawerMode"
import { EntityDrawerTabs } from "./EntityDrawerTabs"
import { FrameContextBridge, type EntityDrawerContext, type EntityDrawerFrameState } from "./entityDrawerFrameContext"

export type { EntityDrawerContext }

export interface EntityDrawerForm {
    id: string
    pending?: boolean
    submitLabel?: string
    /** The drawer's own block on saving (e.g. an open POS session), beyond the edit policy. */
    disabled?: boolean
    /** Fields the form declares; with a locked record, the footer shows only if one is still editable. */
    fields?: string[]
    /** Left side of the footer (e.g. running totals). */
    footerStart?: ReactNode
}

export interface EntityDrawerProps {
    archetype: EntityDrawerArchetype
    /** ENTITY_REGISTRY label: identity, change permission, rail key. */
    label: string
    /** Absent → create. */
    record?: { id?: number | string | null; edit_lock?: EditLock } | null
    /** The detail (with `edit_lock`) is still loading; `record` is the list row. */
    recordPending?: boolean
    open: boolean
    onOpenChange: (open: boolean) => void
    size?: FormComplexity
    status?: { value: string; label?: string }
    actions?: DocumentActionItem[]
    primaryAction?: DocumentActionItem | null
    output?: DocumentOutputActions
    form?: EntityDrawerForm
    /** `record` archetype only: why it is read-only. */
    recordLockReason?: string
    /** Comments/activity key when it differs from the label's comment model (e.g. `category`). */
    auditType?: AuditEntityType
    /** Justified identity override only (component-entity-drawer.md §1). */
    identityOptions?: UseDrawerIdentityOptions
    isLoading?: boolean
    error?: unknown
    /** `"screen"` when the drawer opens on top of another drawer (e.g. a credit line over its account). */
    boundary?: "screen" | "embedded"
    /** Dims the page behind the drawer; default follows `boundary` (none on `"screen"`). */
    showOverlay?: boolean
    children: ReactNode | ((ctx: EntityDrawerContext) => ReactNode)
}

/** Single frame for entity drawers (ADR-0170, component-entity-drawer.md). */
function EntityDrawerRoot({
    archetype, label, record, recordPending = false, open, onOpenChange, size, status,
    actions, primaryAction, output, form, recordLockReason, auditType, identityOptions, isLoading, error, boundary, showOverlay, children,
}: EntityDrawerProps) {
    const preset = ENTITY_DRAWER_PRESETS[archetype]
    const hasRecord = record?.id != null
    const state = useEntityDrawerMode(label, record, { archetype, recordPending, recordLockReason })
    // Identity: a new record gets «Nueva X»; an existing one is named by its own data, whatever the mode.
    const identity = useDrawerIdentity(label, hasRecord ? "view" : "create", record ?? undefined, identityOptions)
    const entityTitle = getEntityMetadata(label)?.title ?? label.split(".").pop() ?? label

    const editable = useMemo(() => new Set(state.editableFields), [state.editableFields])
    const isFieldEditable = (name: string) => (state.readOnly ? editable.has(name) : true)
    const ctx: EntityDrawerContext = { mode: state.mode, readOnly: state.readOnly, editableFields: state.editableFields, isFieldEditable }


    const railKey = `erpgrafico.drawer.sidebar.${label}`
    const railType = auditType ?? auditTypeForLabel(label)
    const rail = preset.rail && railType && record?.id != null
        ? <EntitySidebar entityId={Number(record.id)} entityType={railType} />
        : null

    const formHasEditable = !!form?.fields?.some((f) => editable.has(f))
    // Locked with fields still editable: the form disables the rest per field (ctx.isFieldEditable);
    // otherwise (or when the form does not declare its fields) the whole workspace is disabled.
    // A drawer without `form` (read-only sheet with its own actions) has nothing to lock or warn about.
    const workspaceDisabled = state.pending || !!form?.pending || (!!form && state.readOnly && !formHasEditable)
    const showFooter = !!form && preset.footer && (!state.readOnly || state.pending || formHasEditable)
    const submitText = form?.submitLabel ?? (state.mode === "create" ? `Crear ${entityTitle}` : "Guardar cambios")

    const hasMenu = (actions?.length ?? 0) > 0 || !!primaryAction || !!output
    const headerActions = (status || hasMenu) ? (
        <>
            {status && <StatusBadge status={status.value} label={status.label} />}
            {hasMenu && <DocumentActionsMenu primary={primaryAction} actions={actions} output={output} />}
        </>
    ) : undefined

    const body = typeof children === "function" ? children(ctx) : children
    const frame: EntityDrawerFrameState = { ...ctx, workspaceDisabled, rail, railKey }
    const usesTabs = isTabsElement(body)

    let content: ReactNode
    if (isLoading) {
        content = <SkeletonShell isLoading ariaLabel={`Cargando ${entityTitle.toLowerCase()}`} className="flex-1 space-y-4 p-6" />
    } else if (error) {
        content = (
            <Banner tone="destructive" className="m-6">
                No se pudo cargar {entityTitle.toLowerCase()}: {getErrorMessage(error)}
            </Banner>
        )
    } else {
        content = (
            <div className="flex min-h-0 flex-1 flex-col">
                {form && state.lockReason && (
                    <Banner tone="warning" live="none" className="shrink-0 rounded-none border-x-0 border-t-0">
                        {state.lockReason}
                    </Banner>
                )}
                {usesTabs ? body : (
                    <DrawerLayout
                        contentDisabled={workspaceDisabled}
                        rightRail={rail ?? undefined}
                        rightRailCollapsible
                        rightRailStorageKey={railKey}
                    >
                        {body}
                    </DrawerLayout>
                )}
            </div>
        )
    }

    return (
        <Drawer
            open={open}
            onOpenChange={onOpenChange}
            side={preset.side}
            boundary={boundary}
            showOverlay={showOverlay}
            defaultSize={preset.size(size, hasRecord)}
            fillContent
            contentClassName="p-0"
            icon={identity.icon}
            title={identity.title}
            subtitle={identity.subtitle}
            headerActions={headerActions}
            footer={showFooter && form ? (
                <FormFooter
                    leftActions={form.footerStart}
                    actions={
                        <>
                            <CancelButton onClick={() => onOpenChange(false)} disabled={form.pending} />
                            <SubmitButton type="submit" form={form.id} loading={form.pending} disabled={state.pending || form.disabled}>
                                {submitText}
                            </SubmitButton>
                        </>
                    }
                />
            ) : undefined}
        >
            <FrameContextBridge.Provider value={frame}>{content}</FrameContextBridge.Provider>
        </Drawer>
    )
}

function isTabsElement(node: ReactNode): boolean {
    return typeof node === "object" && node !== null && "type" in node && node.type === EntityDrawerTabs
}

export const EntityDrawer = Object.assign(EntityDrawerRoot, { Tabs: EntityDrawerTabs })

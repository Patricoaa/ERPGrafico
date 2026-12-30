"use client"

import { createContext, useCallback, useId, useContext, useEffect, useRef, useState, type ReactNode } from "react"
import { Undo2 } from "lucide-react"
import { toast } from "sonner"
import { Can } from "@/components/auth"
import {
    Banner,
    EmptyState,
    RouteLoading,
    type DocumentActionItem,
} from "@/components/shared"
import { formatDate, formatTimeOfDay } from "@/components/entity-view"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useOptionalGlobalModalActions } from "@/components/providers/GlobalModalProvider"
import { useAuth } from "@/contexts/AuthContext"
import { EntityDrawer } from "@/features/_shared"
import type { BadgeIntent } from "@/lib/badge-resolvers"
import { fiscalMatchStatusValue } from "@/lib/fiscal-match"
import { useDraftDirtyGuard } from "@/hooks/useDirtyGuard"
import { cn } from "@/lib/utils"
import { applyErrorOf } from "../api/fiscalMatchApi"
import { dteShortLabel } from "../entity-view/fiscalMatch.entity"
import { useFiscalMatchDraft, type FiscalMatchDraft } from "../hooks/useFiscalMatchDraft"
import {
    useApplyFiscalMatch,
    useFiscalMatch,
    useInvalidateFiscalMatch,
    useReleaseFiscalMatch,
    useRetryFiscalIssue,
} from "../hooks/useFiscalMatches"
import type { FiscalMatchDetail, FiscalMatchPart } from "../types/fiscalMatch"
import { FiscalMatchColumnPanel } from "./FiscalMatchColumnPanel"
import { FiscalMatchTotalsSummary } from "./FiscalMatchTotalsSummary"
import { FiscalMatchRegisterSection } from "./FiscalMatchRegisterSection"
import { FiscalMatchRegisterSaleSection } from "./FiscalMatchRegisterSaleSection"
import { businessDayOf, businessToday } from "@/lib/business-date"

export interface FiscalMatchDrawerProps {
    id: number | null
    open: boolean
    onOpenChange: (open: boolean) => void
    /** La ficha pasó a otro grupo tras una acción (el abierto se unió a otro): p. ej. para actualizar la URL. */
    onGroupChange?: (id: number) => void
}

/** Toda acción del cuadre (guardar cambios, devolver, reintentar, alimentar) exige este permiso. */
const CHANGE_PERMISSION = "tax.change_taxperiod"

interface ColumnDef {
    part: FiscalMatchPart
    title: string
}

const DIRECTION_LABELS: Record<FiscalMatchDetail["direction"], string> = { sale: "Venta", purchase: "Compra" }

/** Ventas: ERP → TUU → RCV. Compras: ERP → RCV. */
const SALE_COLUMNS: ColumnDef[] = [
    { part: "erp", title: "Documento ERP" },
    { part: "tuu", title: "Pagos TUU" },
    { part: "rcv", title: "RCV (SII)" },
]
const PURCHASE_COLUMNS: ColumnDef[] = [
    { part: "erp", title: "Documento ERP" },
    { part: "rcv", title: "RCV (SII)" },
]

/** Devolver y reintentar cambian el grupo de inmediato: con cambios en espera se bloquean. */
const LOCKED_HINT = "Guarda o descarta los cambios"

/**
 * Las acciones responden con el grupo resultante. Unir un huérfano lo borra y devuelve el grupo del
 * documento: la ficha pasa a mostrar ese grupo en vez de quedarse en un id que ya no existe.
 */
const FollowGroupContext = createContext<(result: FiscalMatchDetail) => void>(() => undefined)

/** Ejecuta la acción y sigue al grupo resultante; si falla, el hook ya mostró el error. */
function useRunAction() {
    const follow = useContext(FollowGroupContext)
    return useCallback(
        (action: () => Promise<FiscalMatchDetail>) => void action().then(follow).catch(() => undefined),
        [follow],
    )
}

const pendingText = (n: number) => (n === 1 ? "1 cambio sin guardar" : `${n} cambios sin guardar`)

/**
 * Ficha de un grupo de cuadre (`tax.fiscalmatch`) en paneles (ADR-0264): documento ERP, pagos TUU
 * y RCV del SII, cada uno con sus candidatas por coincidencia. Las uniones y salidas quedan en un borrador y se
 * guardan juntas con «Guardar cambios» (`apply`); devolver y reintentar siguen siendo inmediatas.
 */
export function FiscalMatchDrawer({ id, open, onOpenChange, onGroupChange }: FiscalMatchDrawerProps) {
    const formId = useId()
    const { can } = useAuth()
    const readOnly = !can(CHANGE_PERMISSION)
    // Grupo mostrado: sigue al `id` abierto salvo que haya cambios en espera (entonces se pregunta antes).
    const [shownId, setShownId] = useState(id)
    // Grupo al que se movió la ficha tras una unión; vale solo mientras el grupo mostrado sea el mismo.
    const [moved, setMoved] = useState<{ from: number | null; to: number } | null>(null)
    const groupId = moved && moved.from === shownId ? moved.to : shownId
    const { group, isLoading, isError, notFound, refetch } = useFiscalMatch(groupId)
    const follow = useCallback(
        (result: FiscalMatchDetail) => {
            if (result.id === groupId) return
            setMoved({ from: shownId, to: result.id })
            onGroupChange?.(result.id)
        },
        [shownId, groupId, onGroupChange],
    )
    const draft = useFiscalMatchDraft(group)
    const { discard, reconcile } = draft
    // El borrador es de un grupo: abrir otro (o seguir al resultante) lo descarta.
    const [draftGroup, setDraftGroup] = useState(groupId)
    if (draftGroup !== groupId) {
        setDraftGroup(groupId)
        discard()
    }

    // Tras cada refresco del grupo, lo que ya no aplica sale del borrador con un aviso.
    useEffect(() => {
        if (group) reconcile(group, {}).forEach((notice) => toast.info(notice))
    }, [group, reconcile])

    const apply = useApplyFiscalMatch()
    const invalidate = useInvalidateFiscalMatch()
    /** Guarda el borrador; `true` si quedó guardado (lo usa también «Guardar y continuar» de la guarda). */
    const save = async (): Promise<boolean> => {
        if (!group) return false
        draft.clearErrors()
        try {
            const result = await apply.mutateAsync({ id: group.id, changes: draft.pending })
            discard()
            follow(result)
            return true
        } catch (e) {
            // 400 con `change_index`: el motivo va en la tarjeta del cambio y en un solo aviso. El resto
            // (409 motor ocupado, red) ya lo avisó la mutación. El borrador se conserva siempre.
            const err = applyErrorOf(e)
            if (err?.code === "MOVED") {
                // Su registro se movió mientras se editaba: el cambio sale del borrador con el aviso de §7b
                // y las listas se refrescan para no volver a ofrecerlo.
                const notice = draft.drop(err.changeIndex)
                if (notice) toast.info(notice)
                void invalidate()
            } else if (err) {
                draft.markError(err.changeIndex, err.message)
                toast.error("No se pudo guardar el cuadre", { description: err.message })
            }
            return false
        }
    }

    // Guarda de toda la app (cerrar la ficha o su pestaña, salir de la página, abrir otro documento):
    // Guardar y continuar / Descartar y continuar / Seguir editando.
    useDraftDirtyGuard({
        open,
        name: group ? groupTitle(group) : undefined,
        isDirty: draft.isDirty,
        isSubmitting: apply.isPending,
        discard,
        save,
    })

    // Abrir otro grupo (cambia `id`) con cambios en espera pasa por la misma guarda; «Seguir editando»
    // devuelve la URL al grupo que sigue abierto.
    const runGuarded = useOptionalGlobalModalActions()?.runGuarded
    const handledId = useRef(id)
    useEffect(() => {
        if (handledId.current === id) return
        handledId.current = id
        if (id === shownId) return
        const go = () => setShownId(id)
        if (!runGuarded) return go()
        runGuarded(go, () => {
            if (groupId !== null) onGroupChange?.(groupId)
        })
    }, [id, shownId, groupId, runGuarded, onGroupChange])

    const release = useReleaseFiscalMatch()
    const manualMark = group !== undefined && (group.rcv_linked_manually || group.terminal_sales.some((sale) => sale.linked_manually))
    const releaseAction: DocumentActionItem | null = group && !readOnly && group.invoice === null && manualMark ? {
        id: "release",
        label: "Devolver al cruce automático",
        icon: Undo2,
        // Si falla, el hook ya mostró el error.
        onClick: () => void release.mutateAsync({ id: group.id }).then(follow).catch(() => undefined),
        disabled: draft.isDirty || release.isPending,
        disabledReason: draft.isDirty ? LOCKED_HINT : undefined,
    } : null

    const detail = notFound ? (
        <EmptyState context="generic" title="Este cuadre ya no existe" description="Sus registros pasaron a otro grupo." variant="compact" />
    ) : isError ? (
        <EmptyState
            context="generic"
            title="No se pudo cargar el cuadre"
            description="Revisa tu conexión e intenta nuevamente."
            variant="compact"
            action={<Button type="button" variant="outline" size="sm" onClick={() => void refetch()}>Reintentar</Button>}
        />
    ) : isLoading || !group ? (
        // Venta o compra cambian las columnas: hasta tener el grupo no hay forma que dibujar.
        <RouteLoading label="Cargando cuadre" />
    ) : (
        <FollowGroupContext.Provider value={follow}>
            <FiscalMatchBody group={group} draft={draft} readOnly={readOnly} saving={apply.isPending} />
        </FollowGroupContext.Provider>
    )

    return (
        <>
            <EntityDrawer
                archetype="catalog"
                size="master"
                label="tax.fiscalmatch"
                record={group ?? (id ? { id } : null)}
                recordPending={isLoading}
                open={open}
                onOpenChange={onOpenChange}
                status={group ? headerStatus(group, draft) : undefined}
                actions={releaseAction ? [releaseAction] : undefined}
                // Saved as a batch (draft), not field by field: the footer submits the hidden form below.
                form={group ? {
                    id: formId,
                    pending: apply.isPending,
                    disabled: !draft.isDirty || draft.needsPayment,
                    submitLabel: "Guardar cambios",
                    footerStart: (
                        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                            {draft.outcome && <FiscalMatchTotalsSummary group={group} outcome={draft.outcome} />}
                            <DraftSummary draft={draft} />
                            <Button type="button" variant="ghost" size="sm" onClick={discard} disabled={!draft.isDirty || apply.isPending}>Descartar</Button>
                        </div>
                    ),
                } : undefined}
                // A match group is named by its documents, not by the registry template.
                identityOptions={{
                    overrideTitle: group ? groupTitle(group) : "Cuadre",
                    overrideSubtitle: group ? groupSubtitle(group) : undefined,
                }}
            >
                {detail}
            </EntityDrawer>
            {open && <form id={formId} onSubmit={(e) => { e.preventDefault(); void save() }} />}
        </>
    )
}

/** «N cambios sin guardar» (con la lista al pasar el cursor), las consecuencias y si falta un pago. */
function DraftSummary({ draft }: { draft: FiscalMatchDraft }) {
    if (!draft.isDirty) return <span className="text-xs text-muted-foreground">Sin cambios</span>
    return (
        <div className="flex min-w-0 flex-col gap-0.5 text-xs">
            <Tooltip>
                <TooltipTrigger asChild>
                    <span tabIndex={0} className="w-fit font-medium text-foreground underline decoration-dotted underline-offset-2">
                        {pendingText(draft.pending.length)}
                    </span>
                </TooltipTrigger>
                <TooltipContent>
                    <ul className="space-y-0.5">
                        {draft.summary.map((line, i) => <li key={i}>{line}</li>)}
                    </ul>
                </TooltipContent>
            </Tooltip>
            {draft.consequences.map((line) => <span key={line} className="text-muted-foreground">{line}</span>)}
            {draft.needsPayment && <span className="text-warning-text">Falta elegir el pago de una venta TUU</span>}
        </div>
    )
}

function groupTitle(group: FiscalMatchDetail): string {
    if (group.invoice) return `Cuadre ${group.invoice.display_id}`
    return `Cuadre ${dteShortLabel(group.dte_type) ?? ""} (sin documento)`.replace(/\s+/g, " ")
}

/** Estado del grupo; con cambios en espera, el que tendría al guardar (o que se evalúa entonces). */
function headerStatus(group: FiscalMatchDetail, draft: FiscalMatchDraft): { value: string; label: string; intent: BadgeIntent } {
    const next = draft.outcome?.status ?? null
    if (!draft.isDirty) {
        const { status, label, intent } = fiscalMatchStatusValue(group.status, group.status_display)
        return { value: status, label, intent }
    }
    if (next === null) return { value: "unevaluated", label: "Se evalúa al guardar", intent: "neutral" }
    const { status, label, intent } = fiscalMatchStatusValue(next)
    return { value: status, label: `${label} al guardar`, intent }
}

/** «Venta · 03-11-2026 · Revisado hoy a las 13:02». */
function groupSubtitle(group: FiscalMatchDetail): string {
    const at = group.evaluated_at
    const isToday = at !== null && businessDayOf(at) === businessToday()
    return [
        DIRECTION_LABELS[group.direction],
        group.issue_date && formatDate(group.issue_date),
        at ? `Revisado ${isToday ? "hoy" : `el ${formatDate(at)}`} a las ${formatTimeOfDay(at)}` : "Sin revisar",
    ].filter(Boolean).join(" · ")
}

/** El documento ERP ya elegido solo se consulta: su panel cede ancho a los que tienen candidatas. */
const GRID = {
    sale: {
        document: "@4xl:grid-cols-[minmax(0,0.62fr)_minmax(0,1fr)_minmax(0,1fr)]",
        orphan: "@4xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)]",
    },
    purchase: {
        document: "@4xl:grid-cols-[minmax(0,0.62fr)_minmax(0,1.4fr)]",
        orphan: "@4xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]",
    },
} as const

function FiscalMatchBody({ group, draft, readOnly, saving }: { group: FiscalMatchDetail; draft: FiscalMatchDraft; readOnly: boolean; saving: boolean }) {
    const follow = useContext(FollowGroupContext)
    const isOrphan = group.invoice === null
    const feedingDoc = group.direction === "purchase" && isOrphan && group.rcv_documents.length === 1 ? group.rcv_documents[0] : null
    const feedingSaleDoc = group.direction === "sale" && isOrphan && group.rcv_documents.length === 1 && [33, 34].includes(group.rcv_documents[0].dte_type) ? group.rcv_documents[0] : null
    const columns = group.direction === "sale" ? SALE_COLUMNS : PURCHASE_COLUMNS

    return (
        // Los paneles llenan el alto y cada uno se desplaza solo; apilados, se desplaza la ficha.
        <div className="@container flex min-h-0 flex-1 flex-col">
            <FiscalMatchBanners group={group} locked={draft.isDirty} />
            <div className={cn("grid shrink-0 gap-3 pb-6 @4xl:min-h-80 @4xl:flex-1 @4xl:shrink @4xl:grid-rows-[minmax(0,1fr)] @4xl:pb-0", GRID[group.direction][isOrphan ? "orphan" : "document"])}>
                {columns.map((col) => (
                    <FiscalMatchColumnPanel key={col.part} part={col.part} title={col.title} group={group} draft={draft} readOnly={readOnly} disabled={saving}>
                        {col.part === "rcv" && feedingDoc && !readOnly ? (
                            <FiscalMatchRegisterSection groupId={group.id} doc={feedingDoc} onGroupChange={follow} />
                        ) : col.part === "erp" && feedingSaleDoc && !readOnly ? (
                            <FiscalMatchRegisterSaleSection groupId={group.id} doc={feedingSaleDoc} onGroupChange={follow} />
                        ) : null}
                    </FiscalMatchColumnPanel>
                ))}
            </div>
            {/* Sin permiso de cambio no hay pie: los totales van aquí. */}
            {readOnly && draft.outcome && <div className="shrink-0 pt-3"><FiscalMatchTotalsSummary group={group} outcome={draft.outcome} /></div>}
        </div>
    )
}

/** Botón de acción inmediata; con cambios en espera queda deshabilitado y lo explica al pasar el cursor. */
function ImmediateAction({ locked, pending, onClick, children }: { locked: boolean; pending: boolean; onClick: () => void; children: ReactNode }) {
    const button = (
        <Button type="button" size="sm" variant="ghost" disabled={locked || pending} onClick={onClick}>
            {children}
        </Button>
    )
    if (!locked) return button
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <span tabIndex={0}>{button}</span>
            </TooltipTrigger>
            <TooltipContent>{LOCKED_HINT}</TooltipContent>
        </Tooltip>
    )
}

function FiscalMatchBanners({ group, locked }: { group: FiscalMatchDetail; locked: boolean }) {
    const retry = useRetryFiscalIssue()
    const run = useRunAction()
    if (!group.issue_error && !group.closed_period_alert && !group.notice) return null
    return (
        <div className="mb-3 shrink-0">
            {group.issue_error && (
                <Banner
                    tone="destructive"
                    bleed="lg"
                    title="Error al emitir"
                    actions={
                        <Can permission={CHANGE_PERMISSION}>
                            <ImmediateAction locked={locked} pending={retry.isPending} onClick={() => run(() => retry.mutateAsync({ id: group.id }))}>
                                Reintentar emisión
                            </ImmediateAction>
                        </Can>
                    }
                >
                    {[group.issue_error, group.issue_attempted_at && `Intento: ${formatDate(group.issue_attempted_at, true)}`]
                        .filter(Boolean)
                        .join(" · ")}
                </Banner>
            )}
            {group.closed_period_alert && (
                <Banner tone="warning" bleed="lg" title="Cambió en un período cerrado">
                    Este cuadre cambió después de cerrarse su período o de emitirse su documento; revíselo.
                </Banner>
            )}
            {group.notice && <Banner tone="info" bleed="lg" live="none">{group.notice}</Banner>}
        </div>
    )
}

export default FiscalMatchDrawer

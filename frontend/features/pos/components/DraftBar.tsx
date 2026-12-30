"use client"

import type { MouseEventHandler, ReactNode } from "react"
import { Check, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { formatCurrency } from "@/lib/money"
import { cn } from "@/lib/utils"
import type { SyncDraft } from "../hooks/useDraftSync"
import type { DraftSaveState } from "../hooks/useDrafts"
import { formatDraftNumber, resolveDraftPhase, resolveDraftStatus, statusToneBg, statusToneText } from "../utils/draft-status"

const MAX_VISIBLE = 5

const SAVE_TEXT: Record<DraftSaveState["status"], string | null> = {
    idle: null,
    saving: "Guardando…",
    saved: "Guardado",
    error: "No se pudo guardar. Toca para reintentar",
}

interface DraftBarProps {
    drafts: SyncDraft[]
    currentDraftId: number | null
    /** El carrito tiene productos: si aún no es un borrador, se muestra como «Nuevo». */
    hasItems: boolean
    save: DraftSaveState
    getLockInfo: (draftId: number) => { isLocked: boolean, isOwnLock: boolean }
    onOpen: (draft: SyncDraft) => void
    onRetrySave: () => void
}

/** Los primeros borradores, siempre con el que está en el carrito. */
function visibleDrafts(drafts: SyncDraft[], currentDraftId: number | null): SyncDraft[] {
    const first = drafts.slice(0, MAX_VISIBLE)
    const current = drafts.find(d => d.id === currentDraftId)
    if (!current || first.includes(current)) return first
    return [current, ...first.slice(0, MAX_VISIBLE - 1)]
}

/** Guardado del borrador, en el borde del botón: su icono sigue diciendo el paso o quién lo usa. */
function SaveMark({ save }: { save: DraftSaveState }) {
    if (save.status === "saving") {
        return (
            <span data-save="saving" aria-hidden className="absolute inset-x-1.5 bottom-1 h-0.5 overflow-hidden rounded-full">
                <span className="block h-full rounded-full bg-current animate-[pos-draft-saving_1s_ease-in-out_infinite] motion-reduce:animate-none" />
            </span>
        )
    }
    const badge = "absolute -right-1.5 -top-1.5 flex size-4 items-center justify-center rounded-full"
    if (save.status === "error") {
        return <span data-save="error" aria-hidden className={cn(badge, "bg-destructive font-mono text-2xs font-bold leading-none text-destructive-foreground")}>!</span>
    }
    if (save.status === "saved") {
        // La clave reinicia la animación en cada guardado; al terminar, el visto queda invisible.
        return <span key={save.savedAt} data-save="saved" aria-hidden className={cn(badge, "bg-success text-success-foreground opacity-0 animate-[pos-draft-saved_2s_ease-out]")}><Check className="size-2.5" strokeWidth={4} /></span>
    }
    return null
}

interface DraftChipProps {
    label: ReactNode
    /** Primera línea del texto de ayuda en adelante; también es el nombre accesible. */
    details: string[]
    /** El que está en el carrito: el único que muestra el guardado y el único visible en pantallas chicas. */
    current?: boolean
    save?: DraftSaveState
    icon?: LucideIcon
    className?: string
    onClick: MouseEventHandler<HTMLButtonElement>
}

function DraftChip({ label, details, current = false, save, icon: Icon, className, onClick }: DraftChipProps) {
    const saveText = save && SAVE_TEXT[save.status]
    const text = [...(saveText ? [saveText] : []), ...details].join("\n")
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label={text}
                    onClick={onClick}
                    className={cn(
                        "relative h-control-lg min-w-10 shrink-0 gap-1.5 rounded-sm px-2 text-2xs font-medium",
                        current ? "border-solid border-primary shadow-card ring-1 ring-primary/20" : "hidden border-dashed lg:inline-flex",
                        className,
                        save?.status === "error" && "border-destructive ring-destructive",
                    )}
                >
                    <span className="font-mono tabular-nums">{label}</span>
                    {Icon && <Icon className="size-3.5 shrink-0" aria-hidden />}
                    {save && <SaveMark save={save} />}
                </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="max-w-[300px] whitespace-pre-line text-xs">{text}</TooltipContent>
        </Tooltip>
    )
}

/** Borradores de la sesión en la barra superior. Bajo `lg` queda solo el del carrito, con su estado de guardado. */
export function DraftBar({ drafts, currentDraftId, hasItems, save, getLockInfo, onOpen, onRetrySave }: DraftBarProps) {
    const visible = visibleDrafts(drafts, currentDraftId)
    const isUnlisted = hasItems && !visible.some(d => d.id === currentDraftId)
    if (visible.length === 0 && !isUnlisted) return null
    const failed = save.status === "error"

    return (
        <TooltipProvider delayDuration={200}>
            {/* El relleno deja lugar a la marca de la esquina, que `overflow` cortaría. */}
            <div className="flex max-w-[40vw] items-center gap-1 overflow-x-auto px-2 py-2 no-scrollbar">
                {visible.map(draft => {
                    const lock = getLockInfo(draft.id)
                    const current = draft.id === currentDraftId
                    const status = resolveDraftStatus(draft, { isOwnLock: lock.isOwnLock })
                    const phase = resolveDraftPhase(draft)
                    return (
                        <DraftChip
                            key={draft.id}
                            label={formatDraftNumber(draft)}
                            icon={status?.icon}
                            current={current}
                            save={current ? save : undefined}
                            className={cn(
                                status ? [statusToneBg(status.tone), statusToneText(status.tone)] : "bg-muted/20 text-muted-foreground",
                                lock.isLocked && !lock.isOwnLock && "border-destructive/40 opacity-60",
                            )}
                            details={[
                                ...(status ? [status.label] : []),
                                `Borrador: ${draft.name || formatDraftNumber(draft)}`,
                                ...(draft.customer_name ? [`Cliente: ${draft.customer_name}`] : []),
                                ...(phase && status?.label !== `Fase: ${phase.label}` ? [`Fase: ${phase.label}`] : []),
                                `Ítems: ${draft.item_count}`,
                                `Total: ${formatCurrency(draft.total_gross)}`,
                            ]}
                            onClick={() => { if (current && failed) onRetrySave(); else onOpen(draft) }}
                        />
                    )
                })}
                {isUnlisted && (
                    <DraftChip
                        label="Nuevo"
                        current
                        save={save}
                        className="bg-muted/20 text-muted-foreground"
                        details={["Borrador nuevo: se guarda solo"]}
                        onClick={() => { if (failed) onRetrySave() }}
                    />
                )}
            </div>
        </TooltipProvider>
    )
}

import { cn } from "@/lib/utils"
import { type ReactNode } from "react"
import { fadeInClass } from "@/lib/fade-in-class"

interface SkeletonShellProps {
    isLoading: boolean
    /**
     * El componente real con datos de relleno. Obligatorio: sin forma conocida la espera es neutra
     * (`RouteLoading`, `RecordLoading`), no una silueta genérica (ADR-0247).
     */
    children: ReactNode
    className?: string
    ariaLabel?: string
}

/**
 * CSS-based shimmer overlay. When isLoading=true, renders children's DOM
 * structure with shimmer applied via CSS — no parallel skeleton component needed.
 *
 * Usage: pass the real component with empty/placeholder data as children.
 * The component layout IS the skeleton. No drift possible.
 *
 * While loading, the content is `inert`: placeholder controls take no focus, click or keystroke.
 *
 * `isLoading` is for the FIRST load. The children mount again when it ends, which is what forms need to
 * start from the real data; turning it back on while the user works would drop their focus and local state.
 *
 * A default block stands in only when children evaluate to nothing (`data && …`).
 *
 * @example
 * // With placeholder data (preferred — zero layout shift)
 * if (isLoading) return (
 *   <SkeletonShell isLoading>
 *     <InvoiceTable data={SKELETON_ROWS} columns={columns} />
 *   </SkeletonShell>
 * )
 */
export function SkeletonShell({ isLoading, children, className, ariaLabel = 'Cargando...' }: SkeletonShellProps) {
    if (!isLoading) return children ? <>{children}</> : null

    return (
        <>
            {/* Fuera del contenido inerte, que los lectores de pantalla no leen. */}
            <span role="status" className="sr-only">{ariaLabel}</span>
            <div
                data-skeleton-shell
                className={cn(fadeInClass({ duration: 200 }), className)}
                aria-busy="true"
                aria-label={ariaLabel}
                inert
            >
                {children ?? <SkeletonShellPlaceholder />}
            </div>
        </>
    )
}

function SkeletonShellPlaceholder() {
    return (
        <div className="space-y-6 p-8" aria-hidden="true">
            <p className="h-5 w-48">&nbsp;</p>
            <div className="space-y-3">
                <p className="h-10 w-full">&nbsp;</p>
                <p className="h-10 w-full">&nbsp;</p>
                <p className="h-10 w-3/4">&nbsp;</p>
                <p className="h-10 w-full">&nbsp;</p>
            </div>
            <p className="h-10 w-1/3">&nbsp;</p>
        </div>
    )
}

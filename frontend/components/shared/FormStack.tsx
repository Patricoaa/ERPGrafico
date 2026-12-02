import type { ReactNode } from "react"

export type FormStackLevel = "fields" | "sections"

export interface FormStackProps {
    /** `fields` (16 px, por defecto) entre campos; `sections` (32 px) entre secciones. */
    level?: FormStackLevel
    children: ReactNode
    "data-testid"?: string
}

/**
 * Apila campos o secciones con el ritmo de la escala (ADR-0172, `--form-gap-field` y
 * `--form-gap-section`, sobre `--u`: siguen el dial de densidad y puntero).
 *
 * No acepta `className`: el espaciado de un formulario no se escribe a mano. Un contenedor
 * (sin estados `loading`/`empty`/`error`).
 */
export function FormStack({ level = "fields", children, "data-testid": testId }: FormStackProps) {
    return (
        <div
            data-testid={testId}
            className={level === "sections" ? "flex min-w-0 flex-col gap-form-section" : "flex min-w-0 flex-col gap-form-field"}
        >
            {children}
        </div>
    )
}

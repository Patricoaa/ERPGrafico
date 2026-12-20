"use client"

import { createContext, useContext, type ReactNode } from "react"

/** Ancho de un campo en la grilla de 4 columnas (drawers, modales, wizards). */
export type FormSpan4 = 1 | 2 | 3 | 4 | "full"
/** Ancho de un campo en la grilla de 12 columnas (páginas). */
export type FormSpan12 = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | "full"
export type FormGridColumns = 4 | 12

/*
 * Las clases se escriben completas: Tailwind solo genera lo que ve literal en el código.
 *
 * Grilla de 4 columnas, por ancho del contenedor (no del viewport): 1 columna bajo 22rem, 2 bajo @md, 4 desde @md.
 *   span a 2 columnas = ceil(span / 2); a 1 columna todo es ancho completo.
 * Grilla de 12 columnas: 4 columnas bajo @3xl y 12 desde @3xl.
 *   span a 4 columnas = ceil(span / 3).
 */
const ITEM_4: Record<1 | 2 | 3 | 4 | "full", string> = {
    1: "col-span-1 @[22rem]:col-span-1 @md:col-span-1",
    2: "col-span-1 @[22rem]:col-span-1 @md:col-span-2",
    3: "col-span-1 @[22rem]:col-span-2 @md:col-span-3",
    4: "col-span-1 @[22rem]:col-span-2 @md:col-span-4",
    full: "col-span-1 @[22rem]:col-span-2 @md:col-span-4",
}

const ITEM_12: Record<FormSpan12, string> = {
    1: "col-span-1 @3xl:col-span-1",
    2: "col-span-1 @3xl:col-span-2",
    3: "col-span-1 @3xl:col-span-3",
    4: "col-span-2 @3xl:col-span-4",
    5: "col-span-2 @3xl:col-span-5",
    6: "col-span-2 @3xl:col-span-6",
    7: "col-span-3 @3xl:col-span-7",
    8: "col-span-3 @3xl:col-span-8",
    9: "col-span-3 @3xl:col-span-9",
    10: "col-span-4 @3xl:col-span-10",
    11: "col-span-4 @3xl:col-span-11",
    12: "col-span-4 @3xl:col-span-12",
    full: "col-span-4 @3xl:col-span-12",
}

const GRID_4 = "grid min-w-0 grid-cols-1 gap-form-field @[22rem]:grid-cols-2 @md:grid-cols-4"
const GRID_12 = "grid min-w-0 grid-cols-4 gap-form-field @3xl:grid-cols-12"

/** Clases de un `FormGrid.Item`. Un `span` que no cabe en la grilla se trata como ancho completo. */
export function formGridItemClasses(columns: FormGridColumns, span: FormSpan12 = "full"): string {
    if (columns === 4) {
        const known = span === "full" || (typeof span === "number" && span >= 1 && span <= 4)
        if (!known && process.env.NODE_ENV !== "production") {
            console.error(`FormGrid.Item: span={${String(span)}} no cabe en 4 columnas (1-4 o "full"); se usa "full".`)
        }
        return `min-w-0 ${ITEM_4[known ? (span as FormSpan4) : "full"]}`
    }
    return `min-w-0 ${ITEM_12[span]}`
}

const ColumnsContext = createContext<FormGridColumns>(4)

export interface FormGridProps {
    /** 4 en drawers, modales, wizards y sidebars; 12 en páginas completas. */
    columns?: FormGridColumns
    children: ReactNode
    "data-testid"?: string
}

/**
 * Grilla de campos con ancho declarado por campo (ADR-0172). Un único gap (`--form-gap-field`, 16 px)
 * para las dos grillas. Responsive por contenedor: un drawer es estrecho aunque la pantalla sea ancha.
 * No acepta `className`. Un contenedor (sin estados `loading`/`empty`/`error`).
 */
export function FormGrid({ columns = 4, children, "data-testid": testId }: FormGridProps) {
    return (
        <ColumnsContext.Provider value={columns}>
            <div data-testid={testId} className="@container min-w-0">
                <div className={columns === 12 ? GRID_12 : GRID_4}>{children}</div>
            </div>
        </ColumnsContext.Provider>
    )
}

export interface FormGridItemProps {
    /** Ancho del campo: 1 a 4 (o `"full"`) en 4 columnas; 1 a 12 (o `"full"`) en 12. Sin `span`, ancho completo. */
    span?: FormSpan12
    children: ReactNode
    "data-testid"?: string
}

function FormGridItem({ span = "full", children, "data-testid": testId }: FormGridItemProps) {
    const columns = useContext(ColumnsContext)
    return (
        <div data-testid={testId} className={formGridItemClasses(columns, span)}>
            {children}
        </div>
    )
}

FormGrid.Item = FormGridItem

import { z } from "zod"
import type { Entity, FieldId, FieldMap } from "./define-entity"
import { formatNumber } from "./formatters"
import type { StatusValue } from "./value-kinds"

/*
 * Editable collections (P1/P2, ADR-0087 §6.4): the pure half. It lives in core, with no dependency on
 * `@/components/shared`, so feature definitions evaluated inside the shared import graph (a drawer that a
 * barrel pulls in) find `defineEditable` initialized (TC-044). The surface is `surfaces/EditableCollection`.
 */

// ─── Definition ──────────────────────────────────────────────────────────────

/** An option of a `"choice"` cell. */
export interface EditableChoice {
    value: string
    label: string
}

export interface EditableInput<T> {
    /**
     * `"quantity"` / `"money"`: numeric cell. `"text"`: free-text cell (E2). `"choice"`: one of the row's
     * options (e.g. the unit of measure of the line). `"date"`: an ISO date (`yyyy-MM-dd`), validated
     * against open periods. Text, choice and date values live in `textValues` (ADR-0087 amendment 2026-11-26).
     */
    kind: "quantity" | "money" | "text" | "choice" | "date"
    header: string
    /** Accessible name derived from the row (AX-6, ED-1), e.g. "Cantidad a despachar — Papel couché". */
    label: (row: T) => string
    // ── Numeric-only props (ignored when kind === "text") ──────────────────
    min?: number
    max?: (row: T) => number
    step?: (row: T) => number
    initial?: (row: T) => number
    /** Unit of the quantity (e.g. the line UoM). Footer totals are grouped by unit. */
    unit?: (row: T) => string | null | undefined
    /**
     * Domain rule of the cell besides the cap (e.g. "Stock insuficiente (3 disponibles)"). Runs inside
     * the zod schema, so the resolver stays the single validation (invariant #9).
     */
    check?: (row: T, value: number) => string | undefined
    /**
     * When `true` (or a per-row function returning `true`), the cell renders the value as formatted text
     * rather than an editable input. The value is still included in the payload. Numeric and text inputs.
     */
    readOnly?: boolean | ((row: T) => boolean)
    // ── Text, choice and date props (ignored by numeric inputs) ────────────
    /** Initial value for text, choice and date inputs; defaults to `""`. */
    initialText?: (row: T) => string
    placeholder?: string
    /** Text only: the column takes the free width of the table (names, descriptions) instead of the first one. */
    wide?: boolean
    /** Choice and date: an empty value is an error ("Elige una opción" / "Ingresa una fecha"). */
    required?: boolean
    // ── Choice-only ────────────────────────────────────────────────────────
    /**
     * Options of the row. Asynchronous options travel on the row (the screen enriches its rows from a
     * feature hook); while there are none the cell shows the current value and does not validate it.
     * A single option renders as plain text.
     */
    options?: (row: T) => readonly EditableChoice[]
    // ── Date-only ──────────────────────────────────────────────────────────
    /** Periods the date must fall in (`PeriodValidationDateInput`). Default `"accounting"`. */
    validation?: "tax" | "accounting" | "both"
}

/** Text, choice and date inputs hold a string (in `textValues`); the rest are numbers (in `values`). */
export const isStringInput = <T,>(input: EditableInput<T>): boolean =>
    input.kind === "text" || input.kind === "choice" || input.kind === "date"

export type Eligibility = { ok: true } | { ok: false; reason: string }

export interface EditableSpec<T, Id extends string, Inputs extends Record<string, EditableInput<T>>> {
    /** Outline of the table. `none` = bare, like an embedded `Collection`. Default `card`. */
    frame?: "card" | "none"
    rowKey: (row: T) => string | number
    /** Read-only context columns, by entity field id. */
    context: readonly Id[]
    /** Read-only columns after the inputs, for tables whose first column is the edited one (a name). */
    trailing?: readonly Id[]
    inputs: Inputs
    eligible?: (row: T) => Eligibility
    /**
     * Inputs that process the row (the quantity, not its unit cost). They drive "at least one",
     * the "nothing pending" cap and the bulk helpers. Default: every non-text input.
     */
    processed?: readonly (keyof Inputs & string)[]
    /** Per-row status derived from the entered values (Completo / Parcial), rendered by StatusBadge (invariant #7). */
    rowStatus?: (row: T, values: Record<keyof Inputs & string, number>) => StatusValue | null
    footer?: { sum?: readonly (keyof Inputs & string)[] }
    bulk?: readonly ("fillToMax" | "clear")[]
    /** Domain wording for the bulk helpers, e.g. "Despachar todo lo pendiente". */
    bulkLabels?: { fillToMax?: string; clear?: string }
    /**
     * When defined, each row gets a selection checkbox (E3). Unselected rows are skipped in
     * validation and bulk helpers. The label is the accessible name of the checkbox.
     */
    select?: { label: (row: T) => string }
}

export interface EditableDefinition<T, F extends FieldMap<T>, Inputs extends Record<string, EditableInput<T>>>
    extends EditableSpec<T, FieldId<F>, Inputs> {
    entity: Entity<T, F>
}

export function defineEditable<T, F extends FieldMap<T>, Inputs extends Record<string, EditableInput<T>>>(
    entity: Entity<T, F>,
    spec: EditableSpec<T, FieldId<F>, Inputs>,
): EditableDefinition<T, F, Inputs> {
    return { entity, ...spec }
}

// ─── Values & schema (react-hook-form + zodResolver, invariant #9) ───────────

/** Decimals shown for a numeric input: integer steps (units, packs) show none. */
export function decimalsFor<T>(input: EditableInput<T>, row: T): number {
    if (isStringInput(input)) return 0
    const step = input.step?.(row)
    return step !== undefined && step >= 1 ? 0 : 2
}

export function processedInputs<T, F extends FieldMap<T>, I extends Record<string, EditableInput<T>>>(def: EditableDefinition<T, F, I>): (keyof I & string)[] {
    const named = def.processed ? [...def.processed] : (Object.keys(def.inputs) as (keyof I & string)[])
    // String inputs (text, choice, date) never count toward "at least one" (E2).
    return named.filter((name) => !isStringInput(def.inputs[name]))
}

/**
 * Eligibility including the cap: a row with nothing left to process (max 0) is not editable,
 * instead of offering an input that can only hold 0.
 */
export function eligibilityOf<T, F extends FieldMap<T>, I extends Record<string, EditableInput<T>>>(def: EditableDefinition<T, F, I>, row: T): Eligibility {
    const declared = def.eligible?.(row) ?? { ok: true }
    if (!declared.ok) return declared
    const caps = processedInputs(def).map((name) => def.inputs[name].max?.(row))
    if (caps.length > 0 && caps.every((max) => max !== undefined && max <= 0)) return { ok: false, reason: "Sin pendiente" }
    return declared
}

export interface EditableRowValue {
    key: string
    /** Numeric input values (quantity, money). */
    values: Record<string, number>
    /** String input values: text (E2), choice and date. */
    textValues?: Record<string, string>
    /** Row selection state (E3: when `def.select` is defined). */
    selected?: boolean
}

export function initialEditableValues<T, F extends FieldMap<T>, I extends Record<string, EditableInput<T>>>(
    def: EditableDefinition<T, F, I>,
    rows: readonly T[],
): EditableRowValue[] {
    const hasText = Object.values(def.inputs).some(isStringInput)
    return rows.map((row) => {
        const eligible = eligibilityOf(def, row)
        const values: Record<string, number> = {}
        const textValues: Record<string, string> = {}
        for (const [name, input] of Object.entries(def.inputs)) {
            if (isStringInput(input)) {
                textValues[name] = input.initialText?.(row) ?? ""
            } else {
                values[name] = eligible.ok ? input.initial?.(row) ?? 0 : 0
            }
        }
        const base: EditableRowValue = { key: String(def.rowKey(row)), values }
        if (hasText) base.textValues = textValues
        if (def.select !== undefined) base.selected = false
        return base
    })
}

/** Zod schema with per-row caps and eligibility; error paths point at `[index, "values", input]`. */
export function editableSchema<T, F extends FieldMap<T>, I extends Record<string, EditableInput<T>>>(
    def: EditableDefinition<T, F, I>,
    rows: readonly T[],
) {
    const byKey = new Map(rows.map((row) => [String(def.rowKey(row)), row]))
    const processedNames = new Set<string>(processedInputs(def))
    const hasSelect = def.select !== undefined
    return z
        .array(z.object({
            key: z.string(),
            values: z.record(z.string(), z.number()),
            textValues: z.record(z.string(), z.string()).optional(),
            selected: z.boolean().optional(),
        }))
        .superRefine((lines, ctx) => {
            let processed = 0
            lines.forEach((line, index) => {
                // E3: skip unselected rows entirely.
                if (hasSelect && line.selected === false) return
                const row = byKey.get(line.key)
                if (!row) return
                const eligible = eligibilityOf<T, F, I>(def, row)
                for (const [name, input] of Object.entries(def.inputs)) {
                    if (isStringInput(input)) {
                        // E2: free text has no validation; choice and date check presence and membership.
                        const text = line.textValues?.[name] ?? ""
                        const path = [index, "textValues", name]
                        if (input.kind === "choice") {
                            const options = input.options?.(row) ?? []
                            if (!text && input.required) ctx.addIssue({ code: "custom", path, message: "Elige una opción" })
                            else if (text && options.length > 0 && !options.some((o) => o.value === text)) ctx.addIssue({ code: "custom", path, message: "Opción no válida" })
                        } else if (input.kind === "date") {
                            if (!text && input.required) ctx.addIssue({ code: "custom", path, message: "Ingresa una fecha" })
                            else if (text && !/^\d{4}-\d{2}-\d{2}$/.test(text)) ctx.addIssue({ code: "custom", path, message: "Fecha no válida" })
                        }
                        continue
                    }
                    const value = line.values[name] ?? 0
                    if (value > 0 && processedNames.has(name)) processed++
                    const min = input.min ?? 0
                    const max = input.max?.(row)
                    if (!eligible.ok && value > 0) {
                        ctx.addIssue({ code: "custom", path: [index, "values", name], message: eligible.reason })
                    } else if (value < min) {
                        ctx.addIssue({ code: "custom", path: [index, "values", name], message: `Mínimo ${min}` })
                    } else if (max !== undefined && value > max) {
                        ctx.addIssue({ code: "custom", path: [index, "values", name], message: `Máx. ${formatNumber(max, decimalsFor(input, row))}` })
                    } else {
                        const message = value > 0 ? input.check?.(row, value) : undefined
                        if (message) ctx.addIssue({ code: "custom", path: [index, "values", name], message })
                    }
                }
            })
            if (processed === 0) ctx.addIssue({ code: "custom", path: [], message: "Ingresa al menos una cantidad" })
        })
}

/** Error map `{ [rowKey]: { [input]: message } }` from a zod error (or RHF field errors flattened to it). */
export type EditableErrors = Record<string, Record<string, string>>

/**
 * Maps react-hook-form field errors (from `zodResolver(editableSchema)`) to `EditableErrors`.
 * Pass `form.formState.errors.<name>`: the resolver is the single validation (invariant #9).
 */
export function editableErrorsFromForm(errors: unknown, value: EditableRowValue[]): EditableErrors {
    const out: EditableErrors = {}
    if (!errors || typeof errors !== "object") return out
    value.forEach((row, index) => {
        const rowError = (errors as Record<number, unknown>)[index]
        if (!rowError || typeof rowError !== "object") return
        // Numeric cells report under `values`; text, choice and date cells under `textValues`.
        for (const bucket of [(rowError as { values?: unknown }).values, (rowError as { textValues?: unknown }).textValues]) {
            if (!bucket || typeof bucket !== "object") continue
            for (const [name, fieldError] of Object.entries(bucket as Record<string, unknown>)) {
                const message = fieldError && typeof fieldError === "object" ? (fieldError as { message?: unknown }).message : undefined
                if (typeof message === "string") out[row.key] = { ...out[row.key], [name]: message }
            }
        }
    })
    return out
}

/** Flattens a zod error from `editableSchema` into `EditableErrors`. */
export function toEditableErrors(error: z.ZodError, value: EditableRowValue[]): EditableErrors {
    const out: EditableErrors = {}
    for (const issue of error.issues) {
        const [index, , name] = issue.path
        if (typeof index !== "number" || typeof name !== "string") continue
        const key = value[index]?.key
        if (!key) continue
        out[key] = { ...out[key], [name]: issue.message }
    }
    return out
}
